// Native-messaging bridge to local `gh` for authenticated Star / verification.
(function () {
  "use strict";
  const HOST = "com.tuaran.ghia_gh_cli";

  function request(message, options = {}) {
    const connectNative = options.connectNative || (typeof chrome !== "undefined" && chrome.runtime?.connectNative);
    const timeout = options.timeout ?? 20000;
    if (!connectNative) return Promise.reject(new Error("当前环境无法连接 GitHub CLI 本地桥接"));
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (fn, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { port.disconnect(); } catch { /* ignore */ }
        fn(value);
      };
      let port;
      try { port = connectNative(HOST); } catch (error) {
        reject(error);
        return;
      }
      const timer = setTimeout(() => finish(reject, new Error("GitHub CLI 桥接响应超时")), timeout);
      port.onMessage.addListener(response => {
        if (response?.ok) finish(resolve, response);
        else finish(reject, new Error(response?.error || "GitHub CLI 执行失败"));
      });
      port.onDisconnect.addListener(() => {
        if (!settled && chrome.runtime?.lastError) {
          finish(reject, new Error("未安装或未授权 GitHub CLI 本地桥接（见 github/native-host/README.md）"));
        }
      });
      port.postMessage(message);
    });
  }

  async function whoami(options) {
    const response = await request({ cmd: "whoami" }, options);
    return String(response.login || "").trim();
  }

  async function isStarred(repo, options) {
    const response = await request({ cmd: "is_starred", repo }, options);
    return Boolean(response.starred);
  }

  async function star(repo, expectLogin, options) {
    await request({ cmd: "star", repo, expectLogin }, options);
    if (!await isStarred(repo, options)) throw new Error("Star 后仍未在 gh 中确认结果");
  }

  globalThis.GhiaGhCli = { HOST, request, whoami, isStarred, star };
})();