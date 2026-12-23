(function () {
  "use strict";
  const login = () => document.querySelector('meta[name="user-login"]')?.content || "";
  const visible = node => node && node.getClientRects().length && !node.disabled && node.getAttribute("aria-disabled") !== "true";
  const find = selector => [...document.querySelectorAll(selector)].find(visible);
  async function waitFor(read, error) {
    const end = Date.now() + 20000;
    do {
      const value = read();
      if (value) return value;
      await new Promise(resolve => setTimeout(resolve, 400));
    } while (Date.now() < end);
    throw new Error(error);
  }
  function fill(field, value) {
    const prototype = field.tagName === "INPUT" ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function guard(job) {
    const meta = key => document.querySelector('meta[name="octolytics-dimension-repository_' + key + '"]')?.content;
    if (login() !== job.login) throw new Error("当前登录账号已变化");
    if (meta("nwo")?.toLowerCase() !== job.repo.toLowerCase() || meta("public") !== "true") throw new Error("无法确认公开仓库");
  }
  function formFor(actionPath) {
    const wanted = actionPath.toLowerCase();
    return [...document.querySelectorAll("form[action]")].find(form => {
      const raw = form.getAttribute("action") || "";
      try { return new URL(raw, location.href).pathname.toLowerCase() === wanted; }
      catch { return raw.toLowerCase() === wanted; }
    });
  }
  async function execute({ job, verify }) {
    if (!job) return;
    const send = (type, data) => chrome.runtime.sendMessage({ type, id: job.id, login: login(), ...data });
    const done = status => send("ghia-done", { ok: true, status });
    async function click(button, check) {
      guard(job);
      const response = await send("ghia-before-click");
      if (!response?.ok) throw new Error(response?.error || "任务已过期");
      guard(job);
      if (!visible(button) || !check()) throw new Error("页面内容已变化，请核对");
      button.click();
    }
    try {
      guard(job);
      const repo = "/" + job.repo.toLowerCase();
      if (job.task === "repo-star") {
        const starForm = () => formFor(repo + "/star");
        const unstarForm = () => formFor(repo + "/unstar");
        const starButton = () => {
          if (unstarForm()) return null;
          const form = starForm();
          if (form) {
            const inForm = [...form.querySelectorAll("button")].find(visible);
            if (inForm) return inForm;
          }
          return [...document.querySelectorAll("button[aria-label]")].find(button => {
            const label = (button.getAttribute("aria-label") || "").trim();
            return visible(button) && /star/i.test(label) && !/unstar/i.test(label);
          });
        };
        if (verify) {
          await waitFor(() => unstarForm() || starForm(), "未确认 Star 结果");
          if (!unstarForm()) throw new Error("Star 未生效，请核对仓库");
          return done("已 Star");
        }
        if (unstarForm()) return done("此前已 Star");
        const button = await waitFor(starButton, "未找到 Star 按钮");
        await click(button, () => location.pathname.toLowerCase() === repo && starButton() === button);
        await waitFor(unstarForm, "未确认 Star 结果");
        return done("已 Star");
      }
      if (!verify) {
        const title = await waitFor(() => find('input#issue-title, input#issue_title, input[name="issue[title]"], input[aria-label="Add a title" i], input[placeholder="Title" i], input[placeholder="Add a title" i]'), "未找到标题，请核对 Issue 模板");
        const body = await waitFor(() => find('textarea#issue-body, textarea#issue_body, textarea[name="issue[body]"], textarea[aria-label="Markdown value" i], textarea[placeholder*="description" i], textarea[placeholder*="Markdown" i], textarea[aria-label="Issue body" i]'), "未找到正文，请核对模板");
        if (title.value || body.value) throw new Error("已有草稿或模板，请手动核对");
        fill(title, job.title);
        fill(body, job.body);
        const submit = () => [...document.querySelectorAll("main button")].find(el => visible(el) && /^(create issue|submit new issue|创建议题|创建 issue)$/i.test(el.textContent.trim()));
        const button = await waitFor(submit, "未找到可用的创建按钮");
        await click(button, () => location.pathname.toLowerCase() === repo + "/issues/new" && title.value === job.title && body.value === job.body && submit() === button);
      }
      const number = await waitFor(() => {
        const path = location.pathname.toLowerCase();
        if (!path.startsWith(repo + "/issues/") || !/\/issues\/\d+$/.test(path)) return;
        const title = find('[data-testid="issue-title"], .js-issue-title, main h1 bdi');
        if (title?.textContent.trim() === job.title && login() === job.login) return path.split("/").pop();
      }, "提交未确认，请查看仓库，未自动重试");
      return done("已创建 #" + number);
    } catch (error) {
      return send("ghia-done", { ok: false, status: error.message });
    }
  }
  return chrome.runtime.sendMessage({ type: "ghia-ready" }).then(execute).catch(() => {});
})();
