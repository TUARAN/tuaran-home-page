// 东尼抓取 · 后台：按需注入抓取脚本（含所有 iframe / frame）、转发快捷键、处理下载、截图 OCR。

async function listFrameIds(tabId) {
  try {
    const frames = await chrome.webNavigation.getAllFrames({ tabId });
    const ids = (frames || []).filter((f) => !f.errorOccurred).map((f) => f.frameId);
    return ids.length ? [...new Set([0, ...ids])].sort((a, b) => a - b) : [0];
  } catch {
    return [0];
  }
}

async function ensureInjected(tabId, frameId) {
  const target = { tabId, frameIds: [frameId] };
  const [probe] = await chrome.scripting.executeScript({
    target,
    func: () => typeof window.__tonyScraperOp === 'function',
  });
  if (!probe?.result) await chrome.scripting.executeScript({ target, files: ['content.js'] });
}

// 在每个框架里执行一次操作；单个框架失败（跨域受限、正在加载）不影响其他框架。
async function runInFrames(tabId, op, arg) {
  const ids = await listFrameIds(tabId);
  const settled = await Promise.allSettled(
    ids.map(async (frameId) => {
      await ensureInjected(tabId, frameId);
      const [r] = await chrome.scripting.executeScript({
        target: { tabId, frameIds: [frameId] },
        func: (o, a) => (typeof window.__tonyScraperOp === 'function' ? window.__tonyScraperOp(o, a) : null),
        args: [op, arg],
      });
      return { frameId, result: r?.result ?? null };
    }),
  );
  return settled.filter((s) => s.status === 'fulfilled' && s.value.result !== null).map((s) => s.value);
}

async function sendToTab(tab, type) {
  if (!tab?.id) return;
  try {
    await ensureInjected(tab.id, 0);
    await chrome.tabs.sendMessage(tab.id, { type }, { frameId: 0 });
    chrome.action.setBadgeText({ tabId: tab.id, text: '' });
  } catch (error) {
    chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: '#d33' });
    chrome.action.setBadgeText({ tabId: tab.id, text: '×' });
    chrome.action.setTitle({
      tabId: tab.id,
      title: `东尼抓取：此页面不允许注入（${error?.message || error}）`,
    });
  }
}

chrome.action.onClicked.addListener((tab) => sendToTab(tab, 'toggle'));

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'capture-append') sendToTab(tab, 'append');
  if (command === 'ocr-append') sendToTab(tab, 'ocr-append');
});

let creatingOffscreen = null;
let idleTimer = null;

async function ensureOffscreen() {
  const ctxs = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (ctxs.length) return;
  if (!creatingOffscreen) {
    creatingOffscreen = chrome.offscreen
      .createDocument({
        url: 'offscreen.html',
        reasons: ['WORKERS'],
        justification: '在本机运行 Tesseract.js 识别截图文字',
      })
      .finally(() => {
        creatingOffscreen = null;
      });
  }
  await creatingOffscreen;
}

// 截当前可见区域，交给离屏页 OCR。captureVisibleTab 每秒最多 2 次，失败时稍等重试一次。
async function captureAndOcr(sender, msg) {
  const windowId = sender.tab?.windowId;
  let dataUrl;
  try {
    dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
  } catch {
    await new Promise((r) => setTimeout(r, 700));
    dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
  }
  if (sender.tab?.id) chrome.tabs.sendMessage(sender.tab.id, { type: 'ocr-captured' }, { frameId: 0 }).catch(() => {});
  clearTimeout(idleTimer);
  await ensureOffscreen();
  try {
    return await chrome.runtime.sendMessage({ ...msg, target: 'offscreen', type: 'ocr', dataUrl });
  } finally {
    // 识别模型常驻内存约 100–200MB，空闲 3 分钟就关掉离屏页。
    idleTimer = setTimeout(() => chrome.offscreen.closeDocument().catch(() => {}), 3 * 60 * 1000);
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.target === 'offscreen') return false;
  if (msg?.type === 'ocr') {
    captureAndOcr(sender, msg)
      .then((r) => sendResponse(r || { ok: false, error: 'OCR 没有返回' }))
      .catch((error) => sendResponse({ ok: false, error: error?.message || String(error) }));
    return true;
  }
  if (msg?.type === 'frames') {
    const tabId = sender.tab?.id;
    if (!tabId) {
      sendResponse(null);
      return false;
    }
    runInFrames(tabId, msg.op, msg.arg)
      .then(sendResponse)
      .catch(() => sendResponse(null));
    return true;
  }
  if (msg?.type === 'download') {
    const url = `data:${msg.mime};charset=utf-8,${encodeURIComponent(msg.content)}`;
    chrome.downloads
      .download({ url, filename: `东尼抓取/${msg.filename}`, saveAs: false, conflictAction: 'uniquify' })
      .then((id) => sendResponse({ ok: true, id }))
      .catch((error) => sendResponse({ ok: false, error: error?.message || String(error) }));
    return true;
  }
  return false;
});
