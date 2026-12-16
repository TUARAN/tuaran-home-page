// 东尼抓取 · 页面脚本：DOM → 内容块 → Markdown / JSON。
// 由后台在点击图标或快捷键时注入；重复注入时直接跳过。
(() => {
  if (window.__tonyScraperOp) return;

  const VERSION = '0.3.0';
  // 每个框架（iframe / frame）都会注入一份；面板只在顶层出现，其余框架只负责抓自己那一块。
  const IS_TOP = window === window.top;
  const HOST_ID = 'tony-scraper-host';
  const OPTS_KEY = 'tonyScraperOpts';

  const SKIP_TAGS = new Set([
    'script', 'style', 'noscript', 'template', 'svg', 'canvas', 'button', 'input', 'select',
    'textarea', 'option', 'optgroup', 'datalist', 'object', 'embed', 'audio', 'video', 'map',
    'head', 'meta', 'link', 'title', 'math',
  ]);
  const BLOCK_TAGS = new Set([
    'address', 'article', 'aside', 'blockquote', 'body', 'dd', 'details', 'dialog', 'div', 'dl',
    'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'header', 'hgroup', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table',
    'tbody', 'thead', 'tfoot', 'tr', 'td', 'th', 'caption', 'ul', 'center', 'menu', 'search',
    'legend', 'iframe', 'frame', 'frameset', 'slot',
  ]);
  const INLINE_TAGS = new Set([
    'a', 'abbr', 'b', 'bdi', 'bdo', 'br', 'cite', 'code', 'data', 'del', 'dfn', 'em', 'font', 'i',
    'img', 'ins', 'kbd', 'label', 'mark', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup',
    'time', 'u', 'var', 'wbr', 'picture', 'source', 'strike', 'tt', 'big', 'nobr',
  ]);
  // 这些行内标签常被写成 display:block 的卡片，需要看实际样式。
  const MAYBE_BLOCK_INLINE = new Set(['a', 'span', 'label', 'font', 'time', 'small', 'picture']);
  const BLOCK_QS = 'div,p,h1,h2,h3,h4,h5,h6,ul,ol,li,table,section,article,header,footer,blockquote,pre,figure';
  const CHROME_SEL =
    'nav,header,footer,aside,[role="navigation"],[role="banner"],[role="contentinfo"],[role="complementary"]';
  // 表格组件为固定列额外渲染的一份副本，抓了会重复。
  const DUP_SEL =
    '.el-table__fixed,.el-table__fixed-right,.ant-table-fixed-left,.ant-table-fixed-right,.vxe-table--fixed-left-wrapper,.vxe-table--fixed-right-wrapper';
  const DIALOG_SEL = 'dialog,[role="dialog"],[role="alertdialog"],[aria-modal="true"]';

  let opts = {
    fromTop: true,
    autoExpand: true,
    skipChrome: false,
    includeHidden: false,
    maxSteps: 80,
    delay: 800,
    ocrThreshold: 200,
    ocrDelay: 1500,
    ocrWheel: 5,
    ocrFilter: '',
  };

  const state = {
    blocks: [],
    links: new Map(),
    images: new Map(),
    iframes: new Set(),
    frames: 1,
    captures: 0,
    firstAt: null,
    ocrRect: null,
    ocrColumns: null,
    ocrLow: 0,
  };

  let running = false;
  let stopFlag = false;

  // ───────────────────────── 工具函数 ─────────────────────────

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function clean(s) {
    return String(s)
      .split('\n')
      .map((l) => l.replace(/[ \t\u00a0\u200b]+/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  const oneLine = (s) => clean(s).replace(/\s*\n+\s*/g, ' ');

  function plain(md) {
    return String(md)
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\*\*|~~|`/g, '')
      .replace(/\*([^*\n]+)\*/g, '$1')
      .replace(/\\\|/g, '|')
      .trim();
  }

  function wrap(inner, mark) {
    const t = inner.trim();
    if (!t) return inner;
    const lead = inner.match(/^\s*/)[0];
    const trail = inner.match(/\s*$/)[0];
    return `${lead}${mark}${t}${mark}${trail}`;
  }

  function isHidden(el) {
    if (opts.includeHidden) return false;
    if (typeof el.checkVisibility === 'function') {
      if (el.checkVisibility()) return false;
      // display:contents 没有自己的盒子，但子元素可见。
      return getComputedStyle(el).display !== 'contents';
    }
    return getComputedStyle(el).display === 'none';
  }

  function childNodesOf(el) {
    if (el.localName === 'slot') {
      const assigned = el.assignedNodes({ flatten: true });
      return assigned.length ? assigned : [...el.childNodes];
    }
    if (el.shadowRoot) return [...el.shadowRoot.childNodes];
    return [...el.childNodes];
  }

  function isSkipped(el) {
    return el.id === HOST_ID || SKIP_TAGS.has(el.localName);
  }

  function isInlineish(el) {
    const tag = el.localName;
    if (el.id === HOST_ID) return false;
    if (SKIP_TAGS.has(tag)) return true; // 行内渲染时直接输出空串
    if (BLOCK_TAGS.has(tag)) return false;
    if (INLINE_TAGS.has(tag)) {
      if (!MAYBE_BLOCK_INLINE.has(tag)) return true;
      if (el.querySelector(BLOCK_QS)) return false;
      const d = getComputedStyle(el).display;
      return d.startsWith('inline') || d === 'contents' || d === 'none';
    }
    if (el.shadowRoot) return false;
    const d = getComputedStyle(el).display;
    return d.startsWith('inline');
  }

  function absUrl(u) {
    try {
      return new URL(u, location.href).href;
    } catch {
      return u;
    }
  }

  // ───────────────────────── 行内 → Markdown ─────────────────────────

  function imgMd(el, ctx) {
    let src = el.currentSrc || el.getAttribute('src') || '';
    if (!src || src.startsWith('data:')) {
      src = el.getAttribute('data-src') || el.getAttribute('data-original') || el.getAttribute('data-lazy-src') || '';
    }
    if (!src || src.startsWith('data:') || src.startsWith('blob:')) return '';
    if (el.naturalWidth && el.naturalWidth <= 2 && el.naturalHeight <= 2) return ''; // 跟踪像素
    src = absUrl(src);
    const alt = (el.getAttribute('alt') || el.getAttribute('title') || '').replace(/[[\]\n]/g, ' ').trim();
    if (!ctx.images.has(src)) ctx.images.set(src, alt);
    return `![${alt}](${src})`;
  }

  function inl(node, ctx, skipLists = false) {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue.replace(/\s+/g, ' ');
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node;
    const tag = el.localName;
    if (isSkipped(el) || isHidden(el)) return '';
    if (tag === 'br') return '\n';
    if (tag === 'img') return imgMd(el, ctx);
    if (tag === 'iframe' || tag === 'frame') return '';
    if (skipLists && (tag === 'ul' || tag === 'ol')) return '';
    const inner = childNodesOf(el)
      .map((n) => inl(n, ctx, skipLists))
      .join('');
    switch (tag) {
      case 'a': {
        const href = el.getAttribute('href') || '';
        const t = inner.trim().replace(/\s*\n\s*/g, ' ');
        if (!t || !href || href === '#' || href.startsWith('javascript:')) return inner;
        const abs = absUrl(href);
        if (!ctx.links.has(abs)) ctx.links.set(abs, plain(t));
        return `[${t}](${abs})`;
      }
      case 'strong':
      case 'b':
        return wrap(inner, '**');
      case 'em':
      case 'i':
        return wrap(inner, '*');
      case 'del':
      case 's':
      case 'strike':
        return wrap(inner, '~~');
      case 'code':
      case 'kbd':
      case 'tt': {
        const t = inner.trim();
        return t ? `\`${t}\`` : '';
      }
      default:
        if (BLOCK_TAGS.has(tag)) return ` ${inner} `;
        return inner;
    }
  }

  // ───────────────────────── 块级遍历 ─────────────────────────

  function push(out, ctx, type, md, extra = {}) {
    const text = type === 'code' ? md : plain(md);
    if (!text && !/!\[/.test(md)) return;
    out.push({ type, text, md, region: ctx.region, ...extra });
  }

  function walk(parent, ctx, out) {
    let run = [];
    const flush = () => {
      if (!run.length) return;
      const md = clean(run.map((n) => inl(n, ctx)).join(''));
      run = [];
      if (md) push(out, ctx, 'paragraph', md);
    };
    for (const n of childNodesOf(parent)) {
      if (n.nodeType === Node.TEXT_NODE) {
        if (n.nodeValue.trim() || run.length) run.push(n);
        continue;
      }
      if (n.nodeType !== Node.ELEMENT_NODE) continue;
      if (isInlineish(n)) {
        run.push(n);
        continue;
      }
      flush();
      block(n, ctx, out);
    }
    flush();
  }

  function renderList(el, ctx, depth) {
    const ordered = el.localName === 'ol';
    let i = Number(el.getAttribute('start')) || 1;
    const lines = [];
    const items = [];
    for (const li of el.children) {
      if (li.localName !== 'li' || isHidden(li)) continue;
      const t = oneLine(inl(li, ctx, true));
      const nested = [...li.querySelectorAll('ul,ol')]
        .filter((x) => x.closest('li') === li && !isHidden(x))
        .map((x) => renderList(x, ctx, depth + 1))
        .filter((c) => c.md);
      if (!t && !nested.length) continue;
      lines.push(`${'  '.repeat(depth)}${ordered ? `${i++}.` : '-'} ${t}`);
      nested.forEach((c) => lines.push(c.md));
      items.push(nested.length ? { text: plain(t), children: nested.flatMap((c) => c.items) } : plain(t));
    }
    return { md: lines.join('\n'), items };
  }

  function listBlock(el, ctx, out) {
    const lis = [...el.children].filter((c) => c.localName === 'li' && !isHidden(c));
    if (!lis.length) return walk(el, ctx, out);
    // 列表项里是整篇卡片（标题、多段落、表格）时，按容器展开，别压成一行。
    const heavy = lis.some(
      (li) => li.querySelector('h1,h2,h3,h4,h5,h6,table,pre,blockquote') || li.querySelectorAll('p').length > 1,
    );
    if (heavy) {
      lis.forEach((li) => walk(li, ctx, out));
      return;
    }
    const { md, items } = renderList(el, ctx, 0);
    if (md.trim()) push(out, ctx, 'list', md, { ordered: el.localName === 'ol', items });
  }

  function tableBlock(el, ctx, out) {
    // 排版用的表格（单元格里有标题、列表、嵌套表）按容器展开。
    if (el.querySelector('table,h1,h2,h3,h4,ul,ol,pre,blockquote')) {
      for (const cell of el.querySelectorAll('td,th')) {
        if (cell.closest('table') === el && !isHidden(cell)) walk(cell, ctx, out);
      }
      return;
    }
    const rows = [];
    for (const tr of el.rows) {
      if (isHidden(tr)) continue;
      const cells = [...tr.cells].map((c) => oneLine(inl(c, ctx)).replace(/\|/g, '\\|'));
      if (cells.some(Boolean)) rows.push(cells);
    }
    if (!rows.length) return;
    const width = Math.max(...rows.map((r) => r.length));
    rows.forEach((r) => {
      while (r.length < width) r.push('');
    });
    const caption = el.caption ? oneLine(inl(el.caption, ctx)) : '';
    pushTable(out, ctx, caption, rows);
  }

  function tableMd(caption, cells) {
    const width = Math.max(...cells.map((r) => r.length));
    const line = (r) => `| ${[...r, ...Array(width - r.length).fill('')].join(' | ')} |`;
    return [
      ...(caption ? [`**${caption}**`, ''] : []),
      line(cells[0]),
      line(Array(width).fill('---')),
      ...cells.slice(1).map(line),
    ].join('\n');
  }

  function pushTable(out, ctx, caption, cells) {
    push(out, ctx, 'table', tableMd(caption, cells), {
      caption: plain(caption),
      cells,
      rows: cells.map((r) => r.map(plain)),
    });
  }

  // Element UI / Ant Design 等把表头、表体拆成两张 <table>：只有一行的表紧挨着同列数的表时合成一张。
  function joinSplitTables(out) {
    const res = [];
    for (const b of out) {
      const prev = res[res.length - 1];
      if (
        b.type === 'table' && prev?.type === 'table' && prev.cells.length === 1 &&
        prev.cells[0].length === b.cells[0].length && prev.region === b.region
      ) {
        const cells = [prev.cells[0], ...b.cells];
        res[res.length - 1] = { ...b, caption: prev.caption || b.caption, cells, rows: cells.map((r) => r.map(plain)), md: tableMd(prev.caption || b.caption, cells) };
        res[res.length - 1].text = plain(res[res.length - 1].md);
      } else {
        res.push(b);
      }
    }
    return res;
  }

  function block(el, ctx, out) {
    const tag = el.localName;
    if (isSkipped(el)) return;
    if (opts.skipChrome && el.matches(CHROME_SEL)) return;
    if (el.matches(DUP_SEL)) return;
    if (isHidden(el)) return;
    const prevRegion = ctx.region;
    if (el.matches(DIALOG_SEL)) ctx.region = 'dialog';
    try {
      switch (tag) {
        case 'h1':
        case 'h2':
        case 'h3':
        case 'h4':
        case 'h5':
        case 'h6': {
          const md = oneLine(inl(el, ctx));
          if (md) push(out, ctx, 'heading', md, { level: Number(tag[1]) });
          return;
        }
        case 'p': {
          const md = clean(inl(el, ctx));
          if (md) push(out, ctx, 'paragraph', md);
          return;
        }
        case 'pre': {
          const codeEl = el.querySelector('code');
          const cls = `${el.getAttribute('class') || ''} ${codeEl?.getAttribute('class') || ''}`;
          const lang = (cls.match(/(?:language|lang)-([\w+#-]+)/) || [])[1] || '';
          const code = (el.innerText || el.textContent || '').replace(/\n+$/, '');
          if (code.trim()) push(out, ctx, 'code', code, { lang });
          return;
        }
        case 'blockquote': {
          const md = clean(inl(el, ctx));
          if (md) push(out, ctx, 'quote', md);
          return;
        }
        case 'ul':
        case 'ol':
          return listBlock(el, ctx, out);
        case 'table':
          return tableBlock(el, ctx, out);
        case 'hr':
          return;
        case 'iframe':
        case 'frame': {
          // 有真实地址的框架由扩展单独注入、单独上报；这里只内联 about:blank / srcdoc 这类没法单独注入的。
          const src = el.getAttribute('src') || '';
          const inlineOnly = !src || src.startsWith('about:') || src.startsWith('javascript:') || el.hasAttribute('srcdoc');
          if (ctx.frameMode === 'separate' && !inlineOnly) return;
          let doc = null;
          try {
            doc = el.contentDocument;
          } catch {
            doc = null;
          }
          if (doc?.body) walk(doc.body, ctx, out);
          else if (el.src) ctx.iframes.push(el.src);
          return;
        }
        case 'a': {
          if (!el.querySelector(BLOCK_QS)) {
            const md = clean(inl(el, ctx));
            if (md) push(out, ctx, 'paragraph', md);
            return;
          }
          const href = el.getAttribute('href');
          if (href && href !== '#' && !href.startsWith('javascript:')) {
            const abs = absUrl(href);
            if (!ctx.links.has(abs)) ctx.links.set(abs, oneLine(el.innerText || ''));
          }
          return walk(el, ctx, out);
        }
        default:
          return walk(el, ctx, out);
      }
    } finally {
      ctx.region = prevRegion;
    }
  }

  // ───────────────────────── 抓取与合并 ─────────────────────────

  // frameMode: 'separate' = 各框架自己上报；'inline' = 后台不可用时退回在本页内联同源框架。
  function captureNow(frameMode = 'separate') {
    const ctx = { region: 'page', links: new Map(), images: new Map(), iframes: [], frameMode };
    const out = [];
    const root = document.body || document.documentElement;
    if (root) walk(root, ctx, out);
    return {
      url: location.href,
      title: document.title,
      blocks: joinSplitTables(out),
      links: [...ctx.links],
      images: [...ctx.images],
      iframes: ctx.iframes,
    };
  }

  function assignKeys(blocks) {
    const seen = new Map();
    for (const b of blocks) {
      const base =
        b.type === 'table'
          ? `table|${b.caption}|${b.cells[0].join('|')}`
          : `${b.type}|${(b.text || b.md).slice(0, 300)}`;
      const n = (seen.get(base) || 0) + 1;
      seen.set(base, n);
      b.key = `${base}#${n}`;
    }
  }

  function mergeMaps(cap) {
    cap.links.forEach(([h, t]) => {
      if (!state.links.has(h) || (!state.links.get(h) && t)) state.links.set(h, t);
    });
    cap.images.forEach(([s, a]) => {
      if (!state.images.has(s)) state.images.set(s, a);
    });
    cap.iframes.forEach((u) => state.iframes.add(u));
  }

  // 新条目按「前一个已知条目」锚定插入：滚动时虚拟列表被回收的内容也能保留，并保持顺序。
  function anchorMerge(oldArr, newArr, keyOf, onKnown) {
    const known = new Map(oldArr.map((x) => [keyOf(x), x]));
    const before = new Map();
    const after = new Map();
    const tail = [];
    const add = (map, k, arr) => map.set(k, [...(map.get(k) || []), ...arr]);
    let prev = null;
    let pending = [];
    for (const x of newArr) {
      const k = keyOf(x);
      if (known.has(k)) {
        if (onKnown) onKnown(known.get(k), x);
        if (pending.length) {
          if (prev) add(after, prev, pending);
          else add(before, k, pending);
          pending = [];
        }
        prev = k;
      } else {
        pending.push(x);
      }
    }
    if (pending.length) {
      if (prev) add(after, prev, pending);
      else tail.push(...pending);
    }
    let added = 0;
    const res = [];
    for (const x of oldArr) {
      const k = keyOf(x);
      const pre = before.get(k) || [];
      const post = after.get(k) || [];
      res.push(...pre, x, ...post);
      added += pre.length + post.length;
    }
    res.push(...tail);
    return { res, added: added + tail.length };
  }

  function rowKeys(cells) {
    const seen = new Map();
    return cells.map((r) => {
      const base = r.join('\u0001');
      const n = (seen.get(base) || 0) + 1;
      seen.set(base, n);
      return { r, k: `${base}#${n}` };
    });
  }

  // 同一张表（表头相同）再次出现时按行合并，表格边滚边长也只保留一张。
  function mergeTable(oldB, newB) {
    const head = oldB.cells[0];
    const { res, added } = anchorMerge(rowKeys(oldB.cells.slice(1)), rowKeys(newB.cells.slice(1)), (x) => x.k);
    if (!added) return 0;
    oldB.cells = [head, ...res.map((x) => x.r)];
    oldB.rows = oldB.cells.map((r) => r.map(plain));
    oldB.md = tableMd(oldB.caption, oldB.cells);
    oldB.text = plain(oldB.md);
    return added;
  }

  function mergeBlocks(newBlocks) {
    let rowsAdded = 0;
    const { res, added } = anchorMerge(state.blocks, newBlocks, (b) => b.key, (oldB, newB) => {
      if (oldB.type === 'table') rowsAdded += oldB.ocr ? mergeOcrTable(oldB, newB) : mergeTable(oldB, newB);
    });
    state.blocks = res;
    return added + rowsAdded;
  }

  function resetState() {
    state.blocks = [];
    state.links = new Map();
    state.images = new Map();
    state.iframes = new Set();
    state.frames = 1;
    state.captures = 0;
    state.firstAt = null;
    state.ocrColumns = null;
    state.ocrLow = 0;
  }

  // 在所有框架里执行同一个操作，返回 [{ frameId, result }]；后台不可用时只在本页执行。
  async function runOp(op, arg = null) {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'frames', op, arg });
      if (Array.isArray(res) && res.length) return res;
    } catch {
      /* 退回本页 */
    }
    return [{ frameId: 0, result: window.__tonyScraperOp(op, arg, true) }];
  }

  async function freshCapture() {
    resetState();
    return appendCapture();
  }

  async function appendCapture() {
    const res = await runOp('capture', opts);
    // about:blank / srcdoc 框架已由父页面内联，这里丢掉它们的单独上报，避免重复。
    const caps = res.filter((r) => r.result && (r.frameId === 0 || !/^about:/.test(r.result.url)));
    const blocks = [];
    caps.forEach((r) => {
      const cap = r.result;
      mergeMaps(cap);
      cap.blocks.forEach((b) => blocks.push(r.frameId === 0 ? b : { ...b, frameUrl: cap.url }));
    });
    assignKeys(blocks);
    const added = mergeBlocks(blocks);
    state.frames = Math.max(state.frames, caps.length);
    state.captures += 1;
    state.firstAt = state.firstAt || new Date();
    return added;
  }

  // ───────────────────────── 自动展开 / 自动滚动 ─────────────────────────

  const EXPAND_RE = new RegExp(
    [
      '展开', '展开全文', '展开全部', '展开更多', '展开阅读全文', '阅读全文', '查看全文', '查看更多', '查看全部',
      '显示更多', '显示全部', '加载更多', '点击加载更多', '更多评论', '查看更多评论', '展开回复', '查看回复',
      '展开\\s*\\d+\\s*条(回复|评论)?', '查看\\s*\\d+\\s*条(回复|评论)?', '共\\s*\\d+\\s*条回复',
      'show more', 'see more', 'read more', 'load more', 'view more', 'show all', 'see all', 'view all',
      'more replies', 'show replies', 'view replies', 'view \\d+ (more )?repl(y|ies)', '\\d+ more repl(y|ies)',
      'continue reading', 'expand',
    ]
      .map((s) => `(?:${s})`)
      .join('|'),
    'i',
  );
  const EXPAND_FULL = new RegExp(`^(?:${EXPAND_RE.source})$`, 'i');
  const clicked = new WeakSet();

  function normLabel(s) {
    return String(s || '')
      .replace(/\s+/g, ' ')
      .replace(/^[\s+▶▸›»>]+/, '')
      .replace(/[\s…\.>›»▼▾⌄∨+\-:：]+$/, '')
      .trim();
  }

  function expandAll() {
    let count = 0;
    document.querySelectorAll('details:not([open])').forEach((d) => {
      if (d.closest(`#${HOST_ID}`)) return;
      d.open = true;
      count += 1;
    });
    const candidates = document.querySelectorAll('button,[role="button"],a,span,div,p,summary,[aria-expanded="false"]');
    for (const el of candidates) {
      if (count >= 40) break;
      if (clicked.has(el) || el.closest('summary')) continue; // summary 由上面直接展开，点了反而会收起
      const tc = el.textContent || '';
      if (!tc.trim() || tc.length > 60) continue;
      const label = normLabel(el.innerText || tc);
      if (!label || label.length > 24 || !EXPAND_FULL.test(label)) continue;
      // 只点最深那一层，避免同一个按钮的外壳和内层都被点。
      if ([...el.children].some((c) => EXPAND_FULL.test(normLabel(c.innerText || c.textContent)))) continue;
      const a = el.closest('a[href]');
      if (a) {
        const href = a.getAttribute('href') || '';
        if (!(href === '' || href.startsWith('#') || href.startsWith('javascript:'))) continue; // 真链接不点，免得跳走
      }
      if (typeof el.checkVisibility === 'function' && !el.checkVisibility()) continue;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      clicked.add(el);
      try {
        el.click();
        count += 1;
      } catch {
        /* 忽略单个点击失败 */
      }
    }
    return count;
  }

  function isVisibleBox(el) {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function bestScrollableIn(roots) {
    let best = null;
    let bestArea = 0;
    for (const root of roots) {
      for (const el of [root, ...root.querySelectorAll('*')]) {
        if (el.id === HOST_ID) continue;
        if (el.scrollHeight - el.clientHeight < 10 || el.clientHeight < 80) continue;
        if (!/(auto|scroll|overlay)/.test(getComputedStyle(el).overflowY)) continue;
        const area = el.clientWidth * el.clientHeight;
        if (area > bestArea) {
          best = el;
          bestArea = area;
        }
      }
    }
    return best;
  }

  function findScroller() {
    // 有弹窗开着时优先滚弹窗里的列表。
    const dialogs = [...document.querySelectorAll(DIALOG_SEL)].filter(isVisibleBox);
    if (dialogs.length) {
      const inDialog = bestScrollableIn(dialogs);
      if (inDialog) return inDialog;
    }
    const se = document.scrollingElement || document.documentElement;
    if (se.scrollHeight - se.clientHeight > 200) return se;
    return (document.body && bestScrollableIn([document.body])) || se;
  }

  let lastScroller = null;

  function currentScroller() {
    if (!lastScroller || !lastScroller.isConnected) lastScroller = findScroller();
    return lastScroller;
  }

  // 每个框架各自暴露的操作入口，由后台通过 scripting.executeScript 调用。
  window.__tonyScraperOp = (op, arg, local = false) => {
    if (arg && typeof arg === 'object') opts = { ...opts, ...arg };
    switch (op) {
      case 'capture':
        return captureNow(local ? 'inline' : 'separate');
      case 'expand':
        return expandAll();
      case 'top':
        lastScroller = findScroller();
        lastScroller.scrollTo({ top: 0, behavior: 'instant' });
        return true;
      case 'scroll': {
        const sc = currentScroller();
        const before = sc.scrollTop;
        const h = sc.scrollHeight;
        sc.scrollBy({ top: Math.max(200, Math.round(sc.clientHeight * 0.85)), behavior: 'instant' });
        return { moved: Math.abs(sc.scrollTop - before) > 1, h };
      }
      case 'probe':
        return { h: currentScroller().scrollHeight };
      default:
        return null;
    }
  };

  const sum = (res) => res.reduce((n, r) => n + (Number(r.result) || 0), 0);

  async function autoScroll() {
    if (running) return;
    running = true;
    stopFlag = false;
    render();
    try {
      if (opts.fromTop) {
        await runOp('top');
        await sleep(opts.delay);
      }
      let stable = 0;
      for (let step = 1; step <= opts.maxSteps && !stopFlag; step += 1) {
        if (opts.autoExpand && sum(await runOp('expand'))) await sleep(Math.min(opts.delay, 600));
        const added = await appendCapture();
        setStatus(`滚动抓取中 ${step}/${opts.maxSteps} · 本步新增 ${added} 块 · 共 ${state.blocks.length} 块`);
        const scrolled = await runOp('scroll');
        const before = new Map(scrolled.map((r) => [r.frameId, r.result?.h]));
        await sleep(opts.delay);
        const probed = await runOp('probe');
        const progress =
          scrolled.some((r) => r.result?.moved) ||
          probed.some((r) => r.result && before.has(r.frameId) && r.result.h !== before.get(r.frameId));
        if (progress) {
          stable = 0;
        } else {
          stable += 1;
          if (stable >= 3) break;
          await sleep(opts.delay); // 给无限滚动多一点加载时间
        }
      }
      if (opts.autoExpand && sum(await runOp('expand'))) await sleep(600);
      await appendCapture();
      setStatus(
        `${stopFlag ? '已停止' : stable >= 3 ? '已到底' : '已达步数上限'} · 共 ${state.blocks.length} 块，可导出`,
      );
    } catch (error) {
      setStatus(`滚动出错：${error?.message || error}`);
    } finally {
      running = false;
      render();
    }
  }

  // ───────────────────────── OCR（画布 / 云桌面） ─────────────────────────

  const LOW_CONF = 60;

  // 归一化后比相似度，吸收 OCR 每次识别的小抖动（多一个逗号、错一个字）。
  const normOcr = (t) => String(t).replace(/[\s,，.。|:：·]/g, '').toLowerCase();

  function similar(a, b) {
    if (a === b) return 1;
    if (!a || !b) return 0;
    const m = a.length;
    const n = b.length;
    if (Math.abs(m - n) > Math.max(m, n) * 0.3) return 0;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i += 1) {
      const cur = [i];
      for (let j = 1; j <= n; j += 1) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return 1 - prev[n] / Math.max(m, n);
  }

  const escCell = (t) => String(t).replace(/\|/g, '\\|');
  const avg = (arr) => {
    const v = arr.flat().filter((x) => typeof x === 'number');
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
  };

  function ocrTableBlock(t) {
    const cells = t.rows.map((r) => r.map(escCell));
    return {
      type: 'table',
      region: 'ocr',
      ocr: true,
      caption: '',
      cells,
      rows: t.rows,
      cellConf: t.cellConf,
      md: tableMd('', cells),
      text: t.rows.map((r) => r.join(' ')).join('\n'),
    };
  }

  // 同一张 OCR 表跨屏合并：表头不重复，相似行（≥ 0.85）视为同一行，保留置信度更高的那次。
  function mergeOcrTable(oldB, newB) {
    const head = normOcr(oldB.rows[0].join(''));
    const headCells = oldB.rows[0].map(normOcr);
    // 吸顶表头每屏都会再出现一次，可能还粘着半行杂字：一半以上的格和表头一样就当表头。
    const isHead = (r) => {
      const filled = headCells.filter(Boolean);
      const same = r.filter((c, i) => c && headCells[i] && normOcr(c) === headCells[i]).length;
      return filled.length && same >= Math.ceil(filled.length / 2);
    };
    const olds = oldB.rows.slice(1).map((r, i) => ({ r, cells: oldB.cells[i + 1], conf: oldB.cellConf[i + 1], n: normOcr(r.join('')), k: `o${i}` }));
    const news = [];
    newB.rows.forEach((r, i) => {
      const n = normOcr(r.join(''));
      if (similar(n, head) >= 0.85 || isHead(r)) return;
      let best = null;
      let bs = 0;
      const rn = r.map(normOcr);
      for (const o of olds) {
        // 整行相似度，或者按格比：被截掉几格的半行也能认出是同一行。
        const on = o.r.map(normOcr);
        const both = rn.map((c, ci) => [c, on[ci]]).filter(([c, d]) => c && d);
        const cellSc = both.length >= 3 ? both.filter(([c, d]) => similar(c, d) >= 0.85).length / both.length : 0;
        const sc = Math.max(similar(n, o.n), cellSc >= 0.8 ? 0.9 : 0);
        if (sc > bs) {
          bs = sc;
          best = o;
        }
      }
      news.push({ r, cells: newB.cells[i], conf: newB.cellConf[i], n, k: best && bs >= 0.85 ? best.k : `n${state.captures}_${i}` });
    });
    const { res, added } = anchorMerge(olds, news, (x) => x.k, (o, x) => {
      const full = (row) => row.filter(Boolean).length;
      // 格子更全的版本优先；一样全就留置信度高的。
      if (full(x.r) > full(o.r) || (full(x.r) === full(o.r) && avg(x.conf) > avg(o.conf) + 3)) Object.assign(o, { r: x.r, cells: x.cells, conf: x.conf });
    });
    oldB.rows = [oldB.rows[0], ...res.map((x) => x.r)];
    oldB.cells = [oldB.cells[0], ...res.map((x) => x.cells)];
    oldB.cellConf = [oldB.cellConf[0], ...res.map((x) => x.conf)];
    oldB.md = tableMd('', oldB.cells);
    oldB.text = oldB.rows.map((r) => r.join(' ')).join('\n');
    return added;
  }

  function ocrToBlocks(res) {
    let ti = 0;
    const blocks = res.blocks.map((b) => {
      if (b.type === 'table') {
        ti += 1;
        return { ...ocrTableBlock(b), key: `ocrtable#${ti}` };
      }
      const md = b.lines.map((l) => l.replace(/([\\`*_[\]#<>])/g, '\\$1')).join('  \n');
      return { type: 'paragraph', region: 'ocr', ocr: true, md, text: b.text, conf: b.conf };
    });
    // 段落：和已有 OCR 段落足够像就当同一块。
    const seen = new Map();
    for (const b of blocks) {
      if (b.key) continue;
      const n = normOcr(b.text);
      const hit = state.blocks.find((o) => o.ocr && o.type === 'paragraph' && similar(n, normOcr(o.text)) >= 0.85);
      const base = hit ? hit.key.replace(/#\d+$/, '') : `ocrp|${n.slice(0, 200)}`;
      const c = (seen.get(base) || 0) + 1;
      seen.set(base, c);
      b.key = `${base}#${c}`;
    }
    return blocks;
  }

  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  // 截图前把面板藏起来，后台截完图（ocr-captured）就恢复，识别在后台继续跑。
  async function ocrOnce() {
    const host = ui.host;
    if (host) host.style.visibility = 'hidden';
    await nextFrame();
    await sleep(60);
    let res;
    try {
      res = await chrome.runtime.sendMessage({
        type: 'ocr',
        rect: state.ocrRect,
        viewportW: innerWidth,
        viewportH: innerHeight,
        columns: state.ocrColumns,
        opts: { threshold: opts.ocrThreshold, filter: opts.ocrFilter },
      });
    } finally {
      if (host) host.style.visibility = '';
    }
    if (!res?.ok) throw new Error(res?.error || 'OCR 没有返回结果');
    if (res.columns && (!state.ocrColumns || res.columns.length >= state.ocrColumns.length)) state.ocrColumns = res.columns;
    const blocks = ocrToBlocks(res);
    const added = mergeBlocks(blocks);
    state.ocrLow = state.blocks
      .filter((b) => b.ocr && b.type === 'table')
      .reduce((n, b) => n + b.cellConf.flat().filter((c) => typeof c === 'number' && c < LOW_CONF).length, 0);
    state.captures += 1;
    state.firstAt = state.firstAt || new Date();
    return { added, words: res.words, conf: res.conf, ms: res.ms, loadMs: res.loadMs, recheck: res.recheck };
  }

  function ocrSummary(r) {
    const low = state.ocrLow ? ` · ${state.ocrLow} 格置信度低于 ${LOW_CONF}，请核对` : '';
    const re = r.recheck?.cells ? `，复核 ${r.recheck.cells} 格改正 ${r.recheck.fixed} 格` : '';
    return `识别 ${r.words} 个词，平均置信度 ${r.conf}${re}，用时 ${(r.ms / 1000).toFixed(1)} 秒${low}`;
  }

  async function ocrAction(label) {
    if (running) return;
    running = true;
    render();
    setStatus(state.captures ? 'OCR 识别中…' : 'OCR 识别中…首次要加载中文模型，约 5–15 秒');
    try {
      const r = await ocrOnce();
      setStatus(`${label}：新增 ${r.added} 块/行 · ${ocrSummary(r)}`);
    } catch (error) {
      setStatus(`OCR 失败：${error?.message || error}`);
    } finally {
      running = false;
      render();
    }
  }

  // 往画布上发滚轮事件（云桌面客户端会转发给远程）；普通页面就直接滚动。
  async function ocrScrollStep() {
    const r = state.ocrRect || { x: 0, y: 0, w: innerWidth, h: innerHeight };
    const x = r.x + r.w / 2;
    const y = r.y + r.h / 2;
    const el = document.elementsFromPoint(x, y).find((e) => e !== ui.host && !ui.host?.contains(e));
    if (el && el.localName !== 'canvas' && !el.querySelector?.('canvas')) {
      await runOp('scroll');
      return;
    }
    for (let i = 0; i < Math.max(1, opts.ocrWheel); i += 1) {
      el?.dispatchEvent(
        new WheelEvent('wheel', { deltaY: 100, deltaMode: 0, clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true, view: window }),
      );
      await sleep(40);
    }
  }

  async function ocrScroll() {
    if (running) return;
    running = true;
    stopFlag = false;
    render();
    let stable = 0;
    let step = 0;
    try {
      for (step = 1; step <= opts.maxSteps && !stopFlag; step += 1) {
        setStatus(`OCR 滚动抓取 ${step}/${opts.maxSteps} · 识别中…`);
        const r = await ocrOnce();
        setStatus(`OCR 滚动抓取 ${step}/${opts.maxSteps} · 本屏新增 ${r.added} · ${ocrSummary(r)}`);
        stable = r.added ? 0 : stable + 1;
        if (stable >= 2 || stopFlag) break;
        await ocrScrollStep();
        await sleep(opts.ocrDelay);
      }
      setStatus(`${stopFlag ? '已停止' : stable >= 2 ? '连续两屏没有新内容，已停止' : '已达步数上限'} · 共 ${state.blocks.length} 块，可导出${state.ocrLow ? ` · ${state.ocrLow} 格低置信度请核对` : ''}`);
    } catch (error) {
      setStatus(`OCR 滚动出错：${error?.message || error}`);
    } finally {
      running = false;
      render();
    }
  }

  // 框选：盖一层全屏遮罩，拖出一个矩形；Esc 取消。
  function selectRegion() {
    return new Promise((resolve) => {
      const panel = ui.root.querySelector('.panel');
      panel.style.display = 'none';
      const mask = document.createElement('div');
      mask.className = 'mask';
      mask.innerHTML = '<div class="hint">拖动鼠标框出要识别的区域（只框表格更准），Esc 取消</div><div class="box"></div>';
      ui.root.appendChild(mask);
      const box = mask.querySelector('.box');
      let sx = 0;
      let sy = 0;
      let on = false;
      const done = (rect) => {
        mask.remove();
        panel.style.display = '';
        removeEventListener('keydown', onKey, true);
        resolve(rect);
      };
      const onKey = (e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          done(null);
        }
      };
      addEventListener('keydown', onKey, true);
      mask.addEventListener('pointerdown', (e) => {
        on = true;
        sx = e.clientX;
        sy = e.clientY;
        mask.setPointerCapture(e.pointerId);
        Object.assign(box.style, { left: `${sx}px`, top: `${sy}px`, width: '0px', height: '0px', display: 'block' });
      });
      mask.addEventListener('pointermove', (e) => {
        if (!on) return;
        Object.assign(box.style, {
          left: `${Math.min(sx, e.clientX)}px`,
          top: `${Math.min(sy, e.clientY)}px`,
          width: `${Math.abs(e.clientX - sx)}px`,
          height: `${Math.abs(e.clientY - sy)}px`,
        });
      });
      mask.addEventListener('pointerup', (e) => {
        if (!on) return;
        on = false;
        const rect = { x: Math.min(sx, e.clientX), y: Math.min(sy, e.clientY), w: Math.abs(e.clientX - sx), h: Math.abs(e.clientY - sy) };
        done(rect.w > 20 && rect.h > 20 ? rect : null);
      });
    });
  }

  function regionLabel() {
    const r = state.ocrRect;
    return r ? `区域 ${Math.round(r.w)}×${Math.round(r.h)}` : '整屏';
  }

  // ───────────────────────── 导出 ─────────────────────────

  function fmtTime(d = new Date()) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }

  function renderBlock(b) {
    switch (b.type) {
      case 'heading':
        return `${'#'.repeat(b.level || 2)} ${b.md}`;
      case 'code': {
        const fence = b.md.includes('```') ? '````' : '```';
        return `${fence}${b.lang || ''}\n${b.md}\n${fence}`;
      }
      case 'quote':
        return b.md
          .split('\n')
          .map((l) => `> ${l}`)
          .join('\n');
      default:
        return b.md;
    }
  }

  function toMarkdown() {
    const parts = [
      `# ${document.title || location.href}`,
      [`> 来源：${location.href}`, `> 抓取时间：${fmtTime()}`, `> 东尼抓取 v${VERSION} · ${state.blocks.length} 个内容块 · ${state.captures} 次抓取`].join('  \n'),
      '---',
    ];
    let region = 'page';
    for (const b of state.blocks) {
      if (b.region !== region) {
        if (region === 'dialog') parts.push('> 〔弹窗内容结束〕');
        if (b.region === 'dialog') parts.push('> 〔弹窗内容〕');
        if (b.region === 'ocr' && region !== 'ocr') parts.push('> 〔OCR 识别结果：从截图里认出来的文字，数字、姓名请对照原画面核对〕');
        region = b.region;
      }
      parts.push(renderBlock(b));
    }
    return `${parts.join('\n\n')}\n`;
  }

  function getMeta() {
    const pick = (sel, attr = 'content') => document.querySelector(sel)?.getAttribute(attr) || '';
    const group = (sel, attr) => {
      const o = {};
      document.querySelectorAll(sel).forEach((m) => {
        const k = m.getAttribute(attr);
        if (k && !(k in o)) o[k] = m.getAttribute('content') || '';
      });
      return o;
    };
    const jsonLd = [];
    document.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
      try {
        jsonLd.push(JSON.parse(s.textContent));
      } catch {
        /* 页面自带的坏 JSON-LD 忽略 */
      }
    });
    return {
      description: pick('meta[name="description"]'),
      keywords: pick('meta[name="keywords"]'),
      author: pick('meta[name="author"]'),
      lang: document.documentElement.lang || '',
      canonical: pick('link[rel="canonical"]', 'href'),
      openGraph: group('meta[property^="og:"]', 'property'),
      twitter: group('meta[name^="twitter:"]', 'name'),
      jsonLd,
    };
  }

  function toJSON() {
    const blocks = state.blocks.map(({ key, ...b }) => b);
    const data = {
      tool: '东尼抓取',
      version: VERSION,
      url: location.href,
      title: document.title,
      capturedAt: new Date().toISOString(),
      firstCapturedAt: state.firstAt?.toISOString() || null,
      meta: getMeta(),
      stats: {
        blocks: blocks.length,
        captures: state.captures,
        headings: blocks.filter((b) => b.type === 'heading').length,
        paragraphs: blocks.filter((b) => b.type === 'paragraph').length,
        lists: blocks.filter((b) => b.type === 'list').length,
        tables: blocks.filter((b) => b.type === 'table').length,
        codeBlocks: blocks.filter((b) => b.type === 'code').length,
        dialogBlocks: blocks.filter((b) => b.region === 'dialog').length,
        ocrBlocks: blocks.filter((b) => b.ocr).length,
        ocrLowConfidenceCells: state.ocrLow,
        links: state.links.size,
        images: state.images.size,
      },
      outline: blocks.filter((b) => b.type === 'heading').map((b) => ({ level: b.level, text: b.text })),
      blocks,
      links: [...state.links].map(([href, text]) => ({ text, href })),
      images: [...state.images].map(([src, alt]) => ({ alt, src })),
      tables: blocks.filter((b) => b.type === 'table').map((b) => ({ caption: b.caption, rows: b.rows })),
      frames: state.frames,
      unreadableIframes: [...state.iframes],
      ocr: blocks.some((b) => b.ocr)
        ? { engine: 'Tesseract.js 7 · chi_sim+eng', region: state.ocrRect, columns: state.ocrColumns, lowConfidenceBelow: LOW_CONF }
        : null,
    };
    return JSON.stringify(data, null, 2);
  }

  function fileName(ext) {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
    const base = (document.title || location.hostname || 'page')
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
      .replace(/\s+/g, '_')
      .replace(/^[._]+|[._]+$/g, '')
      .slice(0, 60) || 'page';
    return `${base}_${stamp}.${ext}`;
  }

  async function download(content, ext, mime) {
    const filename = fileName(ext);
    try {
      const res = await chrome.runtime.sendMessage({ type: 'download', filename, content, mime });
      if (res?.ok) return setStatus(`已下载到「下载/东尼抓取/${filename}」`);
    } catch {
      /* 后台不可用时走页面内下载 */
    }
    const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    ui.root.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setStatus(`已下载 ${filename}`);
  }

  async function copy(text, label) {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ui.root.appendChild(ta);
      ta.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      ta.remove();
    }
    setStatus(ok ? `${label} 已复制（${text.length.toLocaleString()} 字符）` : '复制失败，请用下载');
  }

  // ───────────────────────── 面板 ─────────────────────────

  const ui = { host: null, root: null, visible: false, previewMode: null };

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif; }
    .panel { position: fixed; right: 16px; bottom: 16px; width: 340px; background: #15171c; color: #e8e8ea;
      border: 1px solid #2c3038; border-radius: 12px; box-shadow: 0 12px 40px rgba(0,0,0,.45); font-size: 12px;
      z-index: 2147483647; overflow: hidden; }
    .head { display: flex; align-items: center; gap: 8px; padding: 9px 12px; background: #1d2027; cursor: move; user-select: none; }
    .logo { width: 18px; height: 18px; border-radius: 5px; background: linear-gradient(135deg,#ff7a45,#ffb020); color: #15171c;
      font-weight: 800; font-size: 11px; display: grid; place-items: center; }
    .title { font-weight: 700; font-size: 13px; flex: 1; }
    .icon { background: none; border: 0; color: #9aa0aa; cursor: pointer; font-size: 14px; padding: 0 4px; }
    .icon:hover { color: #fff; }
    .body { padding: 10px 12px 12px; display: grid; gap: 8px; }
    .min .body { display: none; }
    .row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
    .row.two { grid-template-columns: repeat(2, 1fr); }
    .row.four { grid-template-columns: repeat(4, 1fr); }
    button.b { background: #262a33; color: #e8e8ea; border: 1px solid #343944; border-radius: 7px; padding: 7px 4px;
      font-size: 12px; cursor: pointer; white-space: nowrap; }
    button.b:hover { background: #303541; }
    button.b:disabled { opacity: .45; cursor: not-allowed; }
    button.primary { background: #ff7a45; border-color: #ff7a45; color: #15171c; font-weight: 700; }
    button.primary:hover { background: #ff8f61; }
    button.danger { color: #ff8a8a; }
    .label { color: #8b919c; font-size: 11px; margin-top: 2px; }
    .opts { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 8px; }
    .opts label { display: flex; align-items: center; gap: 5px; cursor: pointer; color: #c9ccd2; }
    .opts input[type=checkbox] { accent-color: #ff7a45; margin: 0; }
    .nums { display: flex; gap: 10px; align-items: center; color: #c9ccd2; }
    .nums input { width: 56px; background: #0f1115; border: 1px solid #343944; color: #e8e8ea; border-radius: 5px; padding: 3px 5px; font-size: 12px; }
    .status { background: #0f1115; border-radius: 7px; padding: 7px 9px; color: #b7bcc5; line-height: 1.5; min-height: 32px; word-break: break-all; }
    .stats { color: #ffb020; }
    textarea.preview { width: 100%; height: 220px; background: #0f1115; color: #d8dbe0; border: 1px solid #2c3038; border-radius: 7px;
      font: 11px/1.5 ui-monospace, Menlo, monospace; padding: 8px; resize: vertical; display: none; }
    textarea.preview.on { display: block; }
    .tip { color: #6f7682; font-size: 11px; line-height: 1.5; }
    .nums input.wide { width: 100%; }
    .nums .grow { flex: 1; display: flex; align-items: center; gap: 4px; }
    .mask { position: fixed; inset: 0; z-index: 2147483647; cursor: crosshair; background: rgba(0,0,0,.18); }
    .mask .hint { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); background: #15171c; color: #fff;
      padding: 6px 12px; border-radius: 6px; font-size: 13px; pointer-events: none; }
    .mask .box { position: fixed; display: none; border: 2px solid #ff7a45; background: rgba(255,122,69,.12); pointer-events: none; }
  `;

  const HTML = `
    <div class="panel">
      <div class="head" data-drag>
        <div class="logo">东</div><div class="title">东尼抓取</div>
        <button class="icon" data-act="min" title="收起">—</button>
        <button class="icon" data-act="close" title="关闭（缓存保留）">✕</button>
      </div>
      <div class="body">
        <div class="label">抓取</div>
        <div class="row">
          <button class="b primary" data-act="fresh" title="清空缓存后抓取当前画面">重新抓取</button>
          <button class="b" data-act="append" title="把当前画面（如刚打开的弹窗）合并进缓存">追加抓取</button>
          <button class="b" data-act="delay" title="3 秒后追加抓取，期间去页面里打开弹窗">3 秒后追加</button>
        </div>
        <div class="row">
          <button class="b primary" data-act="scroll">自动滚动抓取</button>
          <button class="b danger" data-act="stop">停止</button>
          <button class="b" data-act="expand" title="点一遍「展开 / 查看更多」并展开 details">展开一次</button>
        </div>
        <div class="opts">
          <label><input type="checkbox" data-opt="fromTop">滚动前回到顶部</label>
          <label><input type="checkbox" data-opt="autoExpand">自动点「展开/更多」</label>
          <label><input type="checkbox" data-opt="skipChrome">跳过导航/页眉页脚</label>
          <label><input type="checkbox" data-opt="includeHidden">包含隐藏元素</label>
        </div>
        <div class="nums">
          <span>最多 <input type="number" min="1" max="1000" data-num="maxSteps"> 步</span>
          <span>间隔 <input type="number" min="100" max="10000" step="100" data-num="delay"> ms</span>
        </div>
        <div class="label">画布 / 云桌面（OCR，本机识别不联网）· <span class="region">整屏</span></div>
        <div class="row">
          <button class="b primary" data-act="ocr" title="截当前画面识别文字（快捷键 Alt+Shift+O）">OCR 抓取</button>
          <button class="b" data-act="ocr-scroll" title="识别一屏、往下滚一次，直到没有新内容">OCR 滚动抓取</button>
          <button class="b" data-act="region" title="只识别框出的区域，更快更准">框选区域</button>
        </div>
        <div class="nums">
          <span title="比这个亮的像素刷成白色，用来去掉浅色水印；0 为不处理">水印阈值 <input type="number" min="0" max="254" data-num="ocrThreshold"></span>
          <span title="每次往画布发几格滚轮">滚轮 <input type="number" min="1" max="50" data-num="ocrWheel"> 格</span>
        </div>
        <div class="nums">
          <span title="滚动后等远程画面刷新的时间">等待 <input type="number" min="200" max="10000" step="100" data-num="ocrDelay"> ms</span>
          <span class="grow" title="含这些词的识别结果丢掉，逗号分隔（比如水印里的姓名、工号）">过滤 <input class="wide" type="text" data-text="ocrFilter" placeholder="水印文字"></span>
        </div>
        <div class="label">导出</div>
        <div class="row four">
          <button class="b" data-act="copy-md">复制 MD</button>
          <button class="b" data-act="copy-json">复制 JSON</button>
          <button class="b" data-act="dl-md">下载 MD</button>
          <button class="b" data-act="dl-json">下载 JSON</button>
        </div>
        <div class="row">
          <button class="b" data-act="pv-md">预览 MD</button>
          <button class="b" data-act="pv-json">预览 JSON</button>
          <button class="b danger" data-act="clear">清空缓存</button>
        </div>
        <textarea class="preview" readonly></textarea>
        <div class="status"><span class="stats"></span><br><span class="msg">点「重新抓取」或「自动滚动抓取」开始。</span></div>
        <div class="tip">弹窗：先打开弹窗，再按 <b>Alt+Shift+A</b> 或用「3 秒后追加」，避免点面板时弹窗被关掉。</div>
      </div>
    </div>`;

  function setStatus(msg) {
    if (!ui.root) return;
    ui.root.querySelector('.msg').textContent = msg;
    render();
  }

  function render() {
    if (!ui.root) return;
    ui.root.querySelector('.region').textContent = regionLabel();
    ui.root.querySelector('.stats').textContent =
      `缓存 ${state.blocks.length} 块 · 框架 ${state.frames} · 链接 ${state.links.size} · 图片 ${state.images.size} · 抓取 ${state.captures} 次`;
    ui.root.querySelectorAll('[data-act]').forEach((b) => {
      const act = b.dataset.act;
      if (act === 'stop') b.disabled = !running;
      else if (['fresh', 'append', 'delay', 'scroll', 'expand', 'clear', 'ocr', 'ocr-scroll', 'region'].includes(act)) b.disabled = running;
      if (act === 'region') b.textContent = state.ocrRect ? '取消框选' : '框选区域';
    });
    if (ui.previewMode) {
      const ta = ui.root.querySelector('.preview');
      ta.value = ui.previewMode === 'md' ? toMarkdown() : toJSON();
    }
  }

  function saveOpts() {
    try {
      chrome.storage?.local.set({ [OPTS_KEY]: opts });
    } catch {
      /* 扩展重载后旧脚本失效，忽略 */
    }
  }

  async function loadOpts() {
    try {
      const got = await chrome.storage.local.get(OPTS_KEY);
      if (got?.[OPTS_KEY]) opts = { ...opts, ...got[OPTS_KEY] };
    } catch {
      /* 用默认值 */
    }
  }

  function syncOptInputs() {
    ui.root.querySelectorAll('[data-opt]').forEach((i) => {
      i.checked = Boolean(opts[i.dataset.opt]);
    });
    ui.root.querySelectorAll('[data-num]').forEach((i) => {
      i.value = opts[i.dataset.num];
    });
    ui.root.querySelectorAll('[data-text]').forEach((i) => {
      i.value = opts[i.dataset.text] || '';
    });
  }

  // 云桌面 / 远程浏览器（VMware Horizon、Citrix、noVNC 等）把画面画在一整块 canvas 上，没有文字 DOM。
  function remoteCanvasHint() {
    const vw = innerWidth * innerHeight;
    const big = [...document.querySelectorAll('canvas')].some((c) => {
      const r = c.getBoundingClientRect();
      return r.width * r.height > vw * 0.5;
    });
    if (!big) return '';
    return '这一页的主体是一整块画布（云桌面 / 远程浏览器的画面），里面只有像素，没有可读的文字。可以用下面的「OCR 抓取」从截图里认字，或把东尼抓取装进远程桌面里的浏览器。';
  }

  function emptyHint() {
    const remote = remoteCanvasHint();
    if (remote) return `没抓到内容。${remote}`;
    const n = document.querySelectorAll('iframe,frame').length;
    return `没抓到内容。本页有 ${n} 个框架、读到 ${state.frames} 个；若刚更新过扩展，请刷新页面再试。`;
  }

  function guardEmpty() {
    if (state.blocks.length) return false;
    setStatus('缓存是空的，先抓取一次。');
    return true;
  }

  async function onAction(act) {
    switch (act) {
      case 'min':
        ui.root.querySelector('.panel').classList.toggle('min');
        return;
      case 'close':
        hidePanel();
        return;
      case 'fresh': {
        const n = await freshCapture();
        return setStatus(n ? `已抓取 ${n} 块${remoteCanvasHint() ? `。注意：${remoteCanvasHint()}` : ''}` : emptyHint());
      }
      case 'append': {
        const n = await appendCapture();
        return setStatus(`追加抓取：新增 ${n} 块`);
      }
      case 'delay': {
        for (let s = 3; s > 0; s -= 1) {
          setStatus(`${s} 秒后追加抓取，现在去打开弹窗…`);
          await sleep(1000);
        }
        const n = await appendCapture();
        return setStatus(`追加抓取：新增 ${n} 块`);
      }
      case 'scroll':
        return autoScroll();
      case 'ocr':
        return ocrAction('OCR 抓取');
      case 'ocr-scroll':
        return ocrScroll();
      case 'region': {
        if (state.ocrRect) {
          state.ocrRect = null;
          state.ocrColumns = null;
          return setStatus('已取消框选，OCR 识别整屏');
        }
        const rect = await selectRegion();
        if (rect) {
          state.ocrRect = rect;
          state.ocrColumns = null;
        }
        return setStatus(rect ? `已框选 ${Math.round(rect.w)}×${Math.round(rect.h)}，点「OCR 抓取」` : '没有框选');
      }
      case 'stop':
        stopFlag = true;
        return setStatus('正在停止…');
      case 'expand': {
        const n = sum(await runOp('expand'));
        return setStatus(n ? `点开了 ${n} 处，等内容出来后再抓取` : '没找到可展开的按钮');
      }
      case 'clear':
        resetState();
        return setStatus('缓存已清空');
      case 'copy-md':
        if (!guardEmpty()) await copy(toMarkdown(), 'Markdown');
        return;
      case 'copy-json':
        if (!guardEmpty()) await copy(toJSON(), 'JSON');
        return;
      case 'dl-md':
        if (!guardEmpty()) await download(toMarkdown(), 'md', 'text/markdown');
        return;
      case 'dl-json':
        if (!guardEmpty()) await download(toJSON(), 'json', 'application/json');
        return;
      case 'pv-md':
      case 'pv-json': {
        const mode = act === 'pv-md' ? 'md' : 'json';
        const ta = ui.root.querySelector('.preview');
        ui.previewMode = ui.previewMode === mode ? null : mode;
        ta.classList.toggle('on', Boolean(ui.previewMode));
        render();
        return;
      }
      default:
    }
  }

  function enableDrag(panel, handle) {
    let sx = 0;
    let sy = 0;
    let ox = 0;
    let oy = 0;
    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      const r = panel.getBoundingClientRect();
      sx = e.clientX;
      sy = e.clientY;
      ox = r.left;
      oy = r.top;
      handle.setPointerCapture(e.pointerId);
      const move = (ev) => {
        panel.style.left = `${Math.max(0, Math.min(innerWidth - 60, ox + ev.clientX - sx))}px`;
        panel.style.top = `${Math.max(0, Math.min(innerHeight - 30, oy + ev.clientY - sy))}px`;
        panel.style.right = 'auto';
        panel.style.bottom = 'auto';
      };
      const up = () => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
    });
  }

  function buildPanel() {
    const host = document.createElement('div');
    host.id = HOST_ID;
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${CSS}</style>${HTML}`;
    // 面板里的点击、按键不冒泡给页面，减少触发页面快捷键或「点外部关闭」。
    ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'keydown', 'keyup', 'keypress', 'focusin', 'input']
      .forEach((t) => host.addEventListener(t, (e) => e.stopPropagation()));
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (btn && !btn.disabled) onAction(btn.dataset.act);
    });
    root.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.opt) opts[t.dataset.opt] = t.checked;
      if (t.dataset.num) {
        const v = Number(t.value);
        const min = t.dataset.num === 'ocrThreshold' ? 0 : 1;
        if (Number.isFinite(v) && v >= min) opts[t.dataset.num] = Math.round(v);
      }
      if (t.dataset.text) opts[t.dataset.text] = t.value.trim();
      saveOpts();
    });
    enableDrag(root.querySelector('.panel'), root.querySelector('[data-drag]'));
    ui.host = host;
    ui.root = root;
    syncOptInputs();
  }

  function showPanel() {
    if (!ui.host) buildPanel();
    if (!ui.host.isConnected) document.documentElement.appendChild(ui.host);
    ui.host.style.display = '';
    ui.visible = true;
    render();
  }

  function hidePanel() {
    if (ui.host) ui.host.style.display = 'none';
    ui.visible = false;
  }

  if (!IS_TOP) return;

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'toggle') {
      if (ui.visible) hidePanel();
      else showPanel();
    } else if (msg?.type === 'ocr-captured') {
      if (ui.host) ui.host.style.visibility = '';
    } else if (msg?.type === 'ocr-append') {
      showPanel();
      ocrAction('快捷键 OCR');
    } else if (msg?.type === 'append') {
      showPanel();
      appendCapture().then((n) => setStatus(`快捷键追加抓取：新增 ${n} 块`));
    }
  });

  loadOpts().then(() => {
    if (ui.root) syncOptInputs();
  });
})();
