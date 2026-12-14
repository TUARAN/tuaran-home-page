// 东尼抓取 · OCR 版面还原：把 Tesseract 识别出的词框还原成「段落 + 表格」。
// 纯函数，离屏页和 Node 测试共用。坐标单位是页面 CSS 像素。
(function (root) {
  const CJK = /[⺀-鿿豈-﫿　-〿＀-￯]/;

  function median(arr) {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    return s[s.length >> 1];
  }

  const cy = (w) => (w.y0 + w.y1) / 2;
  const hOf = (w) => w.y1 - w.y0;

  // 同一格里的词拼起来：中文之间不加空格，其他按间距加空格。
  function joinWords(ws, h) {
    let s = '';
    let prev = null;
    for (const w of ws) {
      if (prev) {
        const gap = w.x0 - prev.x1;
        const cjk = CJK.test(prev.text.slice(-1)) && CJK.test(w.text[0]);
        if (cjk ? gap > h * 0.9 : gap > h * 0.12) s += ' ';
      }
      s += w.text;
      prev = w;
    }
    return s.trim();
  }

  // 按垂直位置分行。
  function groupRows(words) {
    const ws = [...words].sort((a, b) => cy(a) - cy(b));
    const rows = [];
    for (const w of ws) {
      const c = cy(w);
      const h = hOf(w);
      let hit = null;
      for (let i = rows.length - 1; i >= 0 && i >= rows.length - 4; i -= 1) {
        const r = rows[i];
        if (Math.abs(c - r.cy) < Math.min(h, r.h) * 0.6) {
          hit = r;
          break;
        }
      }
      if (hit) {
        hit.words.push(w);
        hit.cy = hit.words.reduce((n, x) => n + cy(x), 0) / hit.words.length;
        hit.h = median(hit.words.map(hOf));
      } else {
        rows.push({ words: [w], cy: c, h });
      }
    }
    rows.sort((a, b) => a.cy - b.cy);
    for (const r of rows) {
      r.words.sort((a, b) => a.x0 - b.x0);
      r.y0 = Math.min(...r.words.map((w) => w.y0));
      r.y1 = Math.max(...r.words.map((w) => w.y1));
      r.cells = splitCells(r.words, r.h);
    }
    return rows;
  }

  // 行内间距大的地方断开成格。
  function splitCells(words, h) {
    const cells = [];
    let cur = [];
    for (const w of words) {
      const last = cur[cur.length - 1];
      if (last && w.x0 - last.x1 > Math.max(h * 1.1, 10)) {
        cells.push(cur);
        cur = [];
      }
      cur.push(w);
    }
    if (cur.length) cells.push(cur);
    return cells.map((ws) => ({
      words: ws,
      x0: Math.min(...ws.map((w) => w.x0)),
      x1: Math.max(...ws.map((w) => w.x1)),
    }));
  }

  const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

  // 列：以格数最多的行为锚；其他行的格只压住一列时把这列撑宽（表头往往比内容窄），
  // 一列都没压住的补成新列。可沿用上一屏的列（竖向滚动时列位置不变）。
  function buildColumns(rows, hint) {
    const multi = rows.filter((r) => r.cells.length >= 3);
    const anchor = multi.reduce((a, r) => (r.cells.length > (a?.cells.length || 0) ? r : a), null);
    let cols = anchor ? anchor.cells.map((c) => [c.x0, c.x1]) : [];
    if (hint?.length && hint.length >= cols.length) cols = hint.map((c) => [...c]);
    const cells = rows.flatMap((r) => r.cells);
    for (let pass = 0; pass < 2; pass += 1) {
      for (const c of cells) {
        const hits = cols.filter(([a, b]) => overlap(a, b, c.x0, c.x1) > 0);
        if (hits.length === 1) {
          hits[0][0] = Math.min(hits[0][0], c.x0);
          hits[0][1] = Math.max(hits[0][1], c.x1);
        } else if (!hits.length && pass === 1) {
          cols.push([c.x0, c.x1]);
        }
      }
      cols.sort((a, b) => a[0] - b[0]);
    }
    return cols;
  }

  function colOf(cols, w) {
    let best = -1;
    let bestOv = 0;
    cols.forEach(([a, b], i) => {
      const ov = overlap(a, b, w.x0, w.x1);
      if (ov > bestOv) {
        bestOv = ov;
        best = i;
      }
    });
    if (best >= 0) return best;
    const c = (w.x0 + w.x1) / 2;
    let d = Infinity;
    cols.forEach(([a, b], i) => {
      const dd = Math.abs(c - (a + b) / 2);
      if (dd < d) {
        d = dd;
        best = i;
      }
    });
    return best;
  }

  function tableFrom(rows, hint) {
    const cols = buildColumns(rows, hint);
    const n = cols.length;
    // 每行按词分到列。
    let grid = rows.map((r) => {
      const buckets = Array.from({ length: n }, () => []);
      r.words.forEach((w) => buckets[colOf(cols, w)].push(w));
      const filled = buckets.filter((b) => b.length).length;
      return { cy: r.cy, h: r.h, buckets, filled };
    });
    // 单元格折行：只填了少数列、且离最近的满行很近的行，并进那一行。
    const full = (g) => g.filled > Math.max(1, Math.floor(n * 0.4));
    const keep = grid.filter(full);
    if (keep.length) {
      for (const g of grid) {
        if (full(g)) continue;
        let near = null;
        let d = Infinity;
        for (const k of keep) {
          const dd = Math.abs(k.cy - g.cy);
          if (dd < d) {
            d = dd;
            near = k;
          }
        }
        if (near && d < Math.max(g.h, near.h) * 2.2) {
          g.buckets.forEach((b, i) => near.buckets[i].push(...b));
          g.merged = true;
        }
      }
      grid = grid.filter((g) => full(g) || !g.merged);
    }
    // 被截断的行（屏幕边缘或吸顶表头盖住半截）：字高明显偏小，丢掉，滚到下一屏会完整出现。
    const allH = median(rows.flatMap((r) => r.words.map(hOf)));
    grid = grid.filter((g) => {
      const hs = g.buckets.flat().map(hOf);
      return !hs.length || median(hs) >= allH * 0.72;
    });
    const cells = [];
    const conf = [];
    const boxes = [];
    for (const g of grid) {
      const ws = g.buckets.flat();
      boxes.push([Math.min(...ws.map((w) => w.y0)), Math.max(...ws.map((w) => w.y1))]);
      cells.push(
        g.buckets.map((b) => {
          // 折行合并后按「先上后下、再左右」排好再拼。
          const lines = groupRows(b).map((r) => joinWords(r.words, r.h));
          return lines.join(' ').trim();
        }),
      );
      conf.push(g.buckets.map((b) => (b.length ? Math.round(Math.min(...b.map((w) => w.conf))) : null)));
    }
    // 去掉整列都空的列。
    const used = cols.map((_, i) => cells.some((r) => r[i]));
    return {
      type: 'table',
      // 单元格内折行拼接时中文之间不留空格（「有限公 司」→「有限公司」）。
      rows: cells.map((r) => r.filter((_, i) => used[i]).map((c) => c.replace(/([⺀-鿿豈-﫿])\s+(?=[⺀-鿿豈-﫿])/g, '$1'))),
      cellConf: conf.map((r) => r.filter((_, i) => used[i])),
      rowBoxes: boxes.map(([a, b]) => [Math.round(a), Math.round(b)]),
      columns: cols.filter((_, i) => used[i]).map(([a, b]) => [Math.round(a), Math.round(b)]),
      y0: Math.min(...rows.map((r) => r.y0)),
    };
  }

  // Tesseract 偶尔对同一处给出两份重叠的词框，留置信度高的那份。
  function dedupe(words) {
    const ws = [...words].sort((a, b) => b.conf - a.conf);
    const keep = [];
    for (const w of ws) {
      const dup = keep.some((k) => {
        const ov = overlap(k.x0, k.x1, w.x0, w.x1);
        const oy = overlap(k.y0, k.y1, w.y0, w.y1) / Math.max(1, Math.min(k.y1 - k.y0, w.y1 - w.y0));
        if (oy <= 0.5) return false;
        // 同一个字认了两遍：文字相同（或互相包含）且大半重叠；文字不同时要求两框宽度也相近，
        // 否则会把「一个宽框只标了『工』、旁边小框是『号』」这种情况误删。
        const sameText = k.text.includes(w.text) || w.text.includes(k.text);
        const minW = Math.max(1, Math.min(k.x1 - k.x0, w.x1 - w.x0));
        const maxW = Math.max(1, k.x1 - k.x0, w.x1 - w.x0);
        return sameText ? ov / minW > 0.5 : ov / maxW > 0.7;
      });
      if (!dup) keep.push(w);
    }
    return keep;
  }

  // 数字修正：「,.」连写只留第一个符号（1,.621.98 → 1,621.98）；多个小数点时前面的当千分位（1.889.98 → 1,889.98）。
  function fixText(t) {
    let s = t.trim();
    if (!/^[-+]?[\d,.，。]+%?$/.test(s)) return s;
    s = s.replace(/，/g, ',').replace(/。/g, '.').replace(/([,.])[,.]+/g, '$1');
    const dots = s.split('.').length - 1;
    if (dots > 1) {
      const last = s.lastIndexOf('.');
      s = s.slice(0, last).replace(/\./g, ',') + s.slice(last);
    }
    return s;
  }

  // 主入口：words = [{ text, conf, x0, y0, x1, y1 }]
  function layout(words, opts = {}) {
    const filter = (opts.filter || []).filter(Boolean);
    let ws = words
      .map((w) => ({ ...w, text: fixText(w.text || '') }))
      .filter(
        (w) =>
          w.text &&
          w.conf >= (opts.minConf ?? 20) &&
          !filter.some((f) => w.text.includes(f)) &&
          !/^[|丨l!I'"`.,_\-—~]{1,2}$/.test(w.text), // 表格线、噪点
      );
    ws = dedupe(ws);
    const bd = opts.bounds;
    if (bd) ws = ws.filter((w) => w.y0 > bd.y + 1 && w.y1 < bd.y + bd.h - 1); // 贴着截图上下边的词多半被切了一半
    const mh = median(ws.map(hOf));
    ws = ws.filter((w) => hOf(w) >= mh * 0.45 && hOf(w) <= mh * 3); // 太小的是水印残渣，太高的是框线误识
    const rows = groupRows(ws);
    if (!rows.length) return { blocks: [], columns: null };

    // 找表格区域：连续的多格行（中间允许夹最多 3 行少格行，比如折行）。
    const isMulti = (r) => r.cells.length >= 3;
    const regions = [];
    let i = 0;
    while (i < rows.length) {
      if (!isMulti(rows[i])) {
        i += 1;
        continue;
      }
      let j = i;
      let last = i;
      while (j + 1 < rows.length) {
        const nx = rows[j + 1];
        const gap = nx.y0 - rows[j].y1;
        if (gap > Math.max(nx.h, rows[j].h) * 3.5) break;
        if (isMulti(nx)) last = j + 1;
        else if (j + 1 - last > 3) break;
        j += 1;
      }
      // 区域开头之前紧挨着的折行（第一行单元格的上半截）也算进来。
      let start = i;
      while (start > 0 && !isMulti(rows[start - 1]) && rows[start].y0 - rows[start - 1].y1 < rows[start].h * 0.9) start -= 1;
      const multiCount = rows.slice(i, last + 1).filter(isMulti).length;
      // 结尾同理：最后一行单元格的下半截。
      while (last + 1 < rows.length && !isMulti(rows[last + 1]) && rows[last + 1].y0 - rows[last].y1 < rows[last].h * 0.9) last += 1;
      if (multiCount >= 2) regions.push([start, last]);
      i = last + 1;
    }

    const blocks = [];
    let columns = null;
    let para = [];
    const flushPara = () => {
      if (!para.length) return;
      const lines = para.map((r) => r.cells.map((c) => joinWords(c.words, r.h)).join(' | '));
      const all = para.flatMap((r) => r.words);
      blocks.push({
        type: 'paragraph',
        lines,
        text: lines.join('\n'),
        conf: Math.round(all.reduce((n, w) => n + w.conf, 0) / all.length),
        y0: para[0].y0,
      });
      para = [];
    };
    let r = 0;
    let reg = 0;
    while (r < rows.length) {
      if (reg < regions.length && r === regions[reg][0]) {
        flushPara();
        const [a, b] = regions[reg];
        const t = tableFrom(rows.slice(a, b + 1), reg === 0 ? opts.columns : null);
        if (!columns || t.columns.length > columns.length) columns = t.columns;
        blocks.push(t);
        r = b + 1;
        reg += 1;
        continue;
      }
      const row = rows[r];
      const prev = para[para.length - 1];
      if (prev && row.y0 - prev.y1 > Math.max(row.h, prev.h) * 1.2) flushPara();
      para.push(row);
      r += 1;
    }
    flushPara();
    return { blocks, columns };
  }

  const api = { layout, groupRows, joinWords, fixText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TonyOcrLayout = api;
})(typeof self !== 'undefined' ? self : globalThis);
