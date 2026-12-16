// 东尼抓取 · 离屏页：在本机用 Tesseract.js 识别截图（中文简体 + 英文），不联网。
/* global Tesseract, TonyOcrLayout */

const base = (p) => (typeof chrome !== 'undefined' && chrome.runtime?.getURL ? chrome.runtime.getURL(p) : new URL(p, location.href).href);

let workerP = null;

function getWorker() {
  if (!workerP) {
    workerP = Tesseract.createWorker(['chi_sim', 'eng'], 1, {
      workerPath: base('vendor/tesseract/worker.min.js'),
      corePath: base('vendor/tesseract/core'),
      langPath: base('vendor/tesseract/lang'),
      workerBlobURL: false,
      cacheMethod: 'none',
      gzip: true,
    })
      .then(async (w) => {
        await w.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' });
        return w;
      })
      .catch((e) => {
        workerP = null;
        throw e;
      });
  }
  return workerP;
}

// 裁剪、放大、灰度；可选把浅色像素（水印、浅网格）刷白；深色底自动反色。
async function prepare(dataUrl, msg) {
  const img = await createImageBitmap(await (await fetch(dataUrl)).blob());
  const ratio = img.width / (msg.viewportW || img.width);
  const r = msg.rect || { x: 0, y: 0, w: msg.viewportW || img.width, h: msg.viewportH || img.height };
  const sx = Math.max(0, Math.round(r.x * ratio));
  const sy = Math.max(0, Math.round(r.y * ratio));
  const sw = Math.max(1, Math.min(img.width - sx, Math.round(r.w * ratio)));
  const sh = Math.max(1, Math.min(img.height - sy, Math.round(r.h * ratio)));
  let up = Math.max(1, 2.5 / ratio);
  const maxPx = 14e6;
  if (sw * sh * up * up > maxPx) up = Math.max(1, Math.sqrt(maxPx / (sw * sh)));
  const W = Math.round(sw * up);
  const H = Math.round(sh * up);
  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
  const data = ctx.getImageData(0, 0, W, H);
  const px = data.data;
  let sum = 0;
  for (let i = 0; i < px.length; i += 4) {
    const g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    px[i] = g;
    sum += g;
  }
  const invert = sum / (px.length / 4) < 110;
  const thr = Number(msg.opts?.threshold ?? 200);
  for (let i = 0; i < px.length; i += 4) {
    let g = px[i];
    if (invert) g = 255 - g;
    if (thr > 0 && g > thr) g = 255;
    px[i] = px[i + 1] = px[i + 2] = g;
    px[i + 3] = 255;
  }
  ctx.putImageData(data, 0, 0);
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return { blob, k: ratio * up, ox: r.x, oy: r.y, size: [W, H] };
}

async function ocr(msg) {
  const t0 = Date.now();
  const worker = await getWorker();
  const tLoad = Date.now() - t0;
  const { blob, k, ox, oy, size } = await prepare(msg.dataUrl, msg);
  await worker.setParameters({ tessedit_pageseg_mode: '3' });
  const { data } = await worker.recognize(blob, {}, { blocks: true, text: false });
  const words = [];
  for (const b of data.blocks || []) {
    for (const p of b.paragraphs || []) {
      for (const l of p.lines || []) {
        for (const w of l.words || []) {
          words.push({
            text: w.text,
            conf: w.confidence,
            x0: w.bbox.x0 / k + ox,
            y0: w.bbox.y0 / k + oy,
            x1: w.bbox.x1 / k + ox,
            y1: w.bbox.y1 / k + oy,
          });
        }
      }
    }
  }
  const filter = String(msg.opts?.filter || '')
    .split(/[,，\s]+/)
    .filter(Boolean);
  const bounds = { x: ox, y: oy, w: size[0] / k, h: size[1] / k };
  const res = TonyOcrLayout.layout(words, { filter, columns: msg.columns, bounds });
  const recheck = await recheckCells(worker, blob, res, { k, ox, oy, size, filter });
  return {
    recheck,
    ...res,
    words: words.length,
    conf: words.length ? Math.round(words.reduce((n, w) => n + w.conf, 0) / words.length) : 0,
    ms: Date.now() - t0,
    loadMs: tLoad,
    size,
  };
}

const CJK_SPACE = /([⺀-鿿豈-﫿　-〿＀-￯])\s+(?=[⺀-鿿豈-﫿　-〿＀-￯])/g;

// 第二遍：置信度低的格子单独裁出来按「一块文字」再认一次，更准的就替换。整页识别时水印、邻格会干扰，单格往往能认对。
async function recheckCells(worker, blob, res, { k, ox, oy, size, filter }) {
  const jobs = [];
  for (const t of res.blocks) {
    if (t.type !== 'table') continue;
    t.rows.forEach((row, ri) => {
      row.forEach((txt, ci) => {
        const c = t.cellConf[ri][ci];
        if (txt && typeof c === 'number' && c < 80) jobs.push({ t, ri, ci, c });
        // 整行都有字、唯独这一格空着：多半是没检测到（比如很短的序号），单独再看一眼。
        else if (!txt && ri > 0 && row.filter(Boolean).length >= row.length - 2) jobs.push({ t, ri, ci, c: 0, empty: true });
      });
    });
  }
  jobs.sort((a, b) => (a.empty === b.empty ? a.c - b.c : a.empty ? 1 : -1));
  const todo = jobs.slice(0, 80);
  if (!todo.length) return { cells: 0, fixed: 0 };
  await worker.setParameters({ tessedit_pageseg_mode: '6' });
  let fixed = 0;
  for (const j of todo) {
    const [x0, x1] = j.t.columns[j.ci];
    const [y0, y1] = j.t.rowBoxes[j.ri];
    const pad = 5;
    const left = Math.max(0, Math.round((x0 - pad - ox) * k));
    const top = Math.max(0, Math.round((y0 - pad - oy) * k));
    const width = Math.min(size[0] - left, Math.round((x1 - x0 + pad * 2) * k));
    const height = Math.min(size[1] - top, Math.round((y1 - y0 + pad * 2) * k));
    if (width < 8 || height < 8) continue;
    const { data } = await worker.recognize(blob, { rectangle: { left, top, width, height } });
    let txt = data.text.replace(/\s*\n\s*/g, ' ').replace(CJK_SPACE, '$1').trim();
    txt = TonyOcrLayout.fixText(txt);
    if (!txt || filter.some((f) => txt.includes(f))) continue;
    if (j.empty ? data.confidence >= 70 : data.confidence > j.c + 5) {
      j.t.rows[j.ri][j.ci] = txt;
      j.t.cellConf[j.ri][j.ci] = Math.round(data.confidence);
      fixed += 1;
    }
  }
  await worker.setParameters({ tessedit_pageseg_mode: '3' });
  return { cells: todo.length, fixed };
}

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.target !== 'offscreen') return false;
    if (msg.type === 'ocr') {
      ocr(msg)
        .then((r) => sendResponse({ ok: true, ...r }))
        .catch((e) => sendResponse({ ok: false, error: e?.message || String(e) }));
      return true;
    }
    return false;
  });
}

self.__tonyOcr = ocr;
