// Shared by the content scripts and the service worker. DOM helpers run only in content scripts.
(function (root) {
  "use strict";

  const dayKey = (now = Date.now()) => new Date(now + 8 * 3600000).toISOString().slice(0, 10);

  const accountId = account => "@" + String(account || "").trim().replace(/^@+/, "").slice(0, 80);
  function addAccount(row, account, metric) {
    const id = accountId(account);
    const counts = row.accounts?.[id] || {};
    return { ...row, accounts: { ...row.accounts, [id]: { ...counts, [metric]: (counts[metric] || 0) + 1 } } };
  }

  // Keep the original totals even when old records have no reliable account or timestamp.
  function record(history = {}, { id, at, metric, account }) {
    if (id && history.recent?.includes(id)) return history;
    const date = dayKey(at);
    const row = history.days?.[date] || {};
    const next = addAccount({ ...row, [metric]: (row[metric] || 0) + 1 }, account, metric);
    return {
      days: { ...history.days, [date]: next },
      recent: id ? [...(history.recent || []), id].slice(-512) : history.recent || []
    };
  }

  function report(days, date, metrics, account = "") {
    const dates = [];
    const total = {};
    let day = null;
    for (const [key, row] of Object.entries(days)) {
      const counts = account ? row.accounts?.[account] : row;
      if (!counts) continue;
      dates.push(key);
      if (key === date) day = counts;
      for (const [metric] of metrics) total[metric] = (total[metric] || 0) + (Number(counts[metric]) || 0);
    }
    return { dates, day, total: dates.length ? total : null };
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function button(text, label, action) {
    const node = el("button", "", text);
    node.type = "button";
    node.setAttribute("aria-label", label);
    node.onclick = action;
    return node;
  }

  function taskCard(prefix, task, status, enabled, disabled = false) {
    const card = el("article", prefix + "-task-card");
    card.dataset.taskCard = task.id;
    const head = el("div", prefix + "-task-card-head");
    const title = el("div", prefix + "-task-card-title");
    title.append(el("strong", "", task.label), el("small", "", status));
    const toggle = el("label", prefix + "-task-switch");
    const checkbox = el("input", "");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(enabled);
    checkbox.disabled = disabled;
    checkbox.setAttribute("aria-label", task.label + " 加入排班");
    toggle.append(checkbox, el("span", "", "排班"));
    head.append(title, toggle);
    card.append(head, el("p", prefix + "-task-desc", task.description));
    return { card, checkbox };
  }

  function* groupedTasks(container, tasks, enabled) {
    for (const scheduled of [true, false]) {
      const group = tasks.filter(task => Boolean(enabled?.[task.id]) === scheduled);
      if (!group.length) continue;
      container.append(el("strong", "ia-task-group", scheduled ? "已排班" : "未排班"));
      yield* group;
    }
  }

  function create({ metrics, element = el("section", ""), summaryClass = "", statClass = "", format = String, onDate }) {
    const extra = Array.from(element.children);
    element.classList.add("ia-board");
    element.setAttribute("aria-label", "数据统计");
    let selected = "", month = "", days = {}, scope = "", signature = "", note = "";
    const head = el("div", "ia-head");
    const label = el("strong", "", "数据");
    const date = el("small", "");
    const pop = el("div", "ia-pop");
    pop.hidden = true;
    const toggle = button("选日期 ▾", "选择统计日期", () => {
      month = (selected || dayKey()).slice(0, 7);
      open(pop.hidden);
      if (!pop.hidden) calendar();
    });
    toggle.setAttribute("aria-expanded", "false");
    const today = button("今日", "回到今日", () => choose(""));
    const accounts = el("select", "");
    accounts.setAttribute("aria-label", "统计账号");
    accounts.hidden = true;
    accounts.onchange = () => paint();
    head.append(label, date, today, toggle);
    const navigation = el("div", "ia-month");
    const title = el("strong", "");
    const prev = button("‹", "上个月", () => move(-1));
    const next = button("›", "下个月", () => move(1));
    navigation.append(prev, title, next);
    const grid = el("div", "ia-calendar");
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "选择报告日期");
    pop.append(navigation, grid);
    const daily = el("div", "ia-counts " + summaryClass);
    const hint = el("small", "ia-note", "正在读取本机记录…");
    hint.setAttribute("role", "status");
    const totals = el("details", "ia-totals");
    const coverage = el("summary", "");
    const cumulative = el("div", "ia-counts " + summaryClass);
    totals.append(coverage, cumulative);
    element.replaceChildren(head, pop, accounts, daily, hint, ...extra, totals);
    element.addEventListener("keydown", event => {
      if (event.key === "Escape" && !pop.hidden) { open(false); toggle.focus(); }
    });
    element.addEventListener("focusout", event => {
      if (event.relatedTarget && !element.contains(event.relatedTarget)) open(false);
    });

    function open(value) {
      pop.hidden = !value;
      toggle.setAttribute("aria-expanded", String(value));
    }
    function choose(value) {
      selected = value === dayKey() ? "" : value;
      open(false);
      paint();
      toggle.focus();
    }
    function move(delta) {
      const [y, m] = month.split("-").map(Number);
      month = new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
      calendar();
    }
    function calendar() {
      const [y, m] = month.split("-").map(Number);
      const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
      const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const now = dayKey();
      next.disabled = month >= now.slice(0, 7);
      title.textContent = month.replace("-", " 年 ") + " 月";
      grid.replaceChildren(...Array.from("一二三四五六日", day => el("span", "", day)));
      for (let i = 0; i < offset; i++) grid.append(el("span", ""));
      for (let i = 1; i <= count; i++) {
        const key = month + "-" + String(i).padStart(2, "0");
        const recorded = Boolean(accounts.value ? days[key]?.accounts?.[accounts.value] : days[key]);
        const cell = button(String(i), key + (recorded ? " 有记录" : " 无记录"), () => choose(key));
        cell.classList.toggle("has-report", recorded);
        cell.setAttribute("aria-pressed", String(key === (selected || now)));
        cell.disabled = key > now;
        grid.append(cell);
      }
    }
    function cards(container, row, compact) {
      const nodes = [];
      for (const [key, name] of metrics) {
        if (key === "legacy" && !row?.legacy) continue;
        const item = el("div", "ia-stat " + statClass);
        const value = row?.[key] || 0;
        const missing = !row || (row.legacy && ["article", "draft"].includes(key) && !value);
        const count = el("strong", "", missing ? "—" : (compact ? format(value) : String(value)));
        if (!missing) count.title = String(value);
        item.append(el("small", "", name), count);
        nodes.push(item);
      }
      container.replaceChildren(...nodes);
    }
    function paint() {
      const now = dayKey();
      const key = selected || now;
      const { day, total, dates } = report(days, key, metrics, accounts.value);
      date.textContent = key;
      today.disabled = !selected;
      cards(daily, day, false);
      cards(cumulative, total, true);
      const caption = accounts.value === "@" ? "未识别账号" : accounts.value || scope;
      coverage.textContent = "累计统计 · " + caption + " " + dates.length + " 天有记录";
      hint.textContent = (day ? "本机记录 · 北京时间" : "当日暂无本机记录 · 北京时间") + note;
      if (!pop.hidden) calendar();
      onDate?.(key);
    }
    function update(rows, caption = "本机", detail = "") {
      const sig = JSON.stringify([dayKey(), rows, caption, detail]);
      if (sig === signature) return;
      signature = sig;
      days = rows;
      scope = caption;
      note = detail;
      const ids = [...new Set(Object.values(days).flatMap(row => Object.keys(row.accounts || {})))].sort();
      const previous = accounts.value;
      accounts.replaceChildren(...["", ...ids].map(id => {
        const option = el("option", "", id === "@" ? "未识别账号" : id || "本机全部账号");
        option.value = id;
        return option;
      }));
      accounts.value = ids.includes(previous) ? previous : "";
      accounts.hidden = !ids.length;
      paint();
    }
    return { element, update, get date() { return selected || dayKey(); }, error(message) { signature = ""; hint.textContent = message; } };
  }

  const api = { dayKey, accountId, addAccount, record, report, create, taskCard, groupedTasks };
  root.PlatformBoard = api;
  if (typeof module !== "undefined") module.exports = api;
})(globalThis);
