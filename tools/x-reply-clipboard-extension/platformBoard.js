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

  const paceNames = { slow: "慢", medium: "中", fast: "快", turbo: "超快" };
  const taskLists = new WeakMap();

  // Apply the scheduler's two-minute dispatch lease only to the task it owns.
  function taskActivity(id, model, scheduled, now = Date.now()) {
    const scheduler = model.scheduler || {};
    const owned = scheduler.activeTask === id;
    const running = Boolean(model.running || (owned && scheduler.running));
    const dispatch = owned && scheduler.dispatchedAt && !running;
    const opening = Boolean(dispatch && now - scheduler.dispatchedAt < 120000);
    const expired = dispatch && !opening;
    const stopped = model.review || (scheduled && (model.failed || expired));
    const pulse = running ? "running" : opening ? "waiting" : stopped ? "stopped"
      : scheduled && !model.completed ? "waiting" : "idle";
    let status = model.status;
    if (running) status = "执行中";
    else if (opening) status = "等待页面响应";
    else if (expired && scheduled) status = "页面响应超时 · " + status;
    else if (scheduled && !model.completed && !stopped && !(model.nextAt > now)) {
      if (!scheduler.activeTask && scheduler.waiting) status += " · " + scheduler.waiting;
      else if (!owned && scheduler.activeTask) status += " · 排队中";
    }
    return { running, opening, pulse, status };
  }

  function ruleLink(anchor, label) {
    const link = el("a", "ia-task-rule", "查看规则 ↗");
    const id = encodeURIComponent(anchor || "tasks");
    // The query survives redirects that drop fragments. Keep the native anchor too.
    link.href = "https://x.2aran.com/theory?task=" + id + "#" + id;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.draggable = false;
    link.setAttribute("aria-label", "查看" + label + "规则（新标签页）");
    return link;
  }

  function taskCard(task, unified) {
    const card = el("article", "ia-task");
    card.dataset.taskCard = task.id;
    let checkbox;
    if (!unified) {
      const toggle = el("label", "ia-task-toggle");
      checkbox = el("input", "");
      checkbox.type = "checkbox";
      checkbox.setAttribute("aria-label", task.label + " 加入排班");
      toggle.append(checkbox);
      card.append(toggle);
    }
    const details = el(unified ? "div" : "details", "ia-task-body");
    const summary = el(unified ? "div" : "summary", "ia-task-caption");
    const head = el("span", "ia-task-head");
    head.append(el("strong", "", task.label));
    if (task.category) head.append(el("span", "ia-task-badge", task.category));
    if (!unified) head.append(el("span", "ia-task-view"));
    const status = el("small", "ia-task-status");
    const note = el("small", "ia-task-note");
    summary.append(head, status, note);
    const controls = el("div", "ia-task-controls");
    let select;
    if (task.hasPace) {
      const label = el("label", "", "频率");
      select = el("select", "");
      select.setAttribute("aria-label", task.label + " 频率");
      for (const [value, text] of Object.entries(paceNames)) {
        const option = el("option", "", text);
        option.value = value;
        select.append(option);
      }
      label.append(select);
      controls.append(label);
    }
    const run = el("button", "ia-task-run");
    run.type = "button";
    run.dataset.taskRun = task.id;
    controls.append(run);
    const review = unified && button("", "", () => model.onReview?.());
    if (review) controls.append(review);
    details.append(summary, ruleLink(task.ruleId, task.label), controls);
    const orbit = el("span", "xrc-schedule-orbit-dot");
    const dots = el("span", "xrc-schedule-wait-dots");
    for (let i = 0; i < 6; i++) dots.append(el("i", ""));
    for (const decoration of [orbit, dots]) decoration.setAttribute("aria-hidden", "true");
    card.append(details, orbit, dots);

    let model, enabled, saving = false;
    if (checkbox) checkbox.onchange = async () => {
      saving = checkbox.disabled = true;
      try { await model.onToggle(checkbox.checked); }
      finally {
        saving = false;
        checkbox.checked = enabled;
        checkbox.disabled = Boolean(model.disabled);
      }
    };
    if (select) select.onchange = () => model.onPace(select.value, paceNames[select.value]);
    run.onclick = () => model.onRun();

    function update(next, scheduled) {
      model = next;
      enabled = scheduled;
      if (checkbox) card.dataset.selected = String(scheduled);
      const activity = taskActivity(task.id, model, scheduled);
      card.dataset.running = String(activity.running);
      card.dataset.pulse = activity.pulse;
      if (checkbox && !saving) {
        checkbox.checked = scheduled;
        checkbox.disabled = Boolean(model.disabled);
      }
      if (select && select.value !== model.pace) select.value = model.pace;
      status.textContent = [activity.status, select && paceNames[model.pace] && "频率 " + paceNames[model.pace], model.meta].filter(Boolean).join(" · ");
      note.hidden = !model.note;
      note.textContent = model.note || "";
      run.disabled = Boolean(model.disabled || activity.running || activity.opening || model.runDisabled);
      run.textContent = model.runLabel || "立即执行";
      run.setAttribute("aria-label", task.label + " " + run.textContent);
      if (review) {
        review.hidden = !model.onReview;
        review.disabled = Boolean(model.reviewDisabled || activity.running || activity.opening);
        review.textContent = model.reviewLabel || "核对结果";
        review.setAttribute("aria-label", task.label + " " + review.textContent);
      }
    }
    return { card, update };
  }

  function scheduleHeader() {
    const element = el("div", "ia-schedule-header");
    const heading = el("strong", "ia-task-group");
    const error = el("small", "");
    error.setAttribute("role", "alert");
    error.hidden = true;
    const toggle = button("", "", async () => {
      if (toggle.disabled) return;
      saving = toggle.disabled = true;
      error.hidden = true;
      try { await model.onSchedule(!model.scheduleEnabled); }
      catch (cause) {
        error.textContent = cause?.message || "排班设置失败，请重试";
        error.hidden = false;
      }
      finally {
        saving = false;
        toggle.disabled = Boolean(model.scheduleDisabled);
      }
    });
    element.append(heading, toggle, error);
    let model, saving = false;
    function update(next, total) {
      model = next;
      heading.textContent = "全部任务 · " + total;
      toggle.textContent = model.scheduleEnabled ? "暂停排班" : "启动排班";
      toggle.setAttribute("aria-label", toggle.textContent + "（当前平台）");
      toggle.disabled = saving || Boolean(model.scheduleDisabled);
    }
    return { element, update };
  }

  // Keep details, focus and select nodes across the platform refresh timers.
  // Platforms outside the shared pool still manage per-task participation.
  function taskCards(container, tasks, enabled, describe, schedule) {
    const unified = Boolean(schedule);
    let list = taskLists.get(container);
    if (!list || list.unified !== unified) {
      container.classList.add("ia-tasks");
      container.classList.toggle("ia-unified", unified);
      list = { unified, rows: new Map(), header: unified && scheduleHeader(),
        headings: !unified && [el("strong", "ia-task-group"), el("strong", "ia-task-group")] };
      taskLists.set(container, list);
    }
    const children = [];
    function appendTasks(group, scheduled) {
      for (const task of group) {
        if (!list.rows.has(task.id)) list.rows.set(task.id, taskCard(task, unified));
        const row = list.rows.get(task.id);
        row.update(describe(task), scheduled);
        children.push(row.card);
      }
    }
    if (unified) {
      list.header.update(schedule, tasks.length);
      children.push(list.header.element);
      appendTasks(tasks, schedule.scheduleEnabled);
    } else {
      for (const scheduled of [true, false]) {
        const group = tasks.filter(task => Boolean(enabled?.[task.id]) === scheduled);
        if (!group.length) continue;
        const heading = list.headings[Number(scheduled)];
        heading.textContent = (scheduled ? "已排班" : "未排班") + " · " + group.length;
        children.push(heading);
        appendTasks(group, scheduled);
      }
    }
    if (children.length !== container.children.length || children.some((node, i) => container.children[i] !== node)) {
      container.replaceChildren(...children);
    }
  }

  const poolPlatforms = { x: "X", juejin: "掘金", xhs: "小红书", csdn: "CSDN", zhihu: "知乎", toutiao: "今日头条" };
  const poolSources = { harness: "Harness", fallback: "规则回退", priority: "评论回复优先", manual: "手动" };
  const poolResults = {
    published: "已发布", success: "成功", ok: "已完成", failed: "失败", skipped: "已跳过", stopped: "已停止",
    empty: "暂无内容", waiting: "等待中", limited: "额度受限", "rate-limit": "频率受限", "ai-error": "生成失败"
  };
  const poolAccount = card => poolPlatforms[card.platform] + " · " + (card.account || "未识别账号");
  const poolReady = card => !card.active && card.eligibleReason === "";
  const poolRank = card => card.active ? 0 : poolReady(card) ? 1 : 2;

  function poolTime(at) {
    if (!at) return "";
    const date = new Date(at + 8 * 3600000);
    return Number.isFinite(date.getTime()) ? date.toISOString().slice(5, 16).replace("T", " ") : "";
  }

  const poolState = card => card.active ? "active" : poolReady(card) ? "ready" : "waiting";
  function poolStatus(card) {
    if (!card.active) return poolReady(card) ? "可执行" : card.eligibleReason || "未就绪";
    return card.phase === "starting" ? "等待页面启动" : card.phase === "stopping" ? "停止中" : "执行中";
  }

  function poolCard(card, now) {
    const item = el("article", "ia-pool-card");
    item.dataset.state = poolState(card);
    const status = poolStatus(card);
    const head = el("div", "ia-task-head");
    head.append(el("strong", "", poolAccount(card)), el("span", "ia-pool-status", status));
    const facts = [card.label];
    if (card.frequency) facts.push("频率 " + card.frequency);
    facts.push("额度 " + (card.quota || "—"));
    if (card.nextAt > now) facts.push((status === "冷却中" ? "冷却至 " : "下次 ") + poolTime(card.nextAt));
    const result = Object.hasOwn(poolResults, card.lastResult) ? poolResults[card.lastResult] : card.lastResult;
    const recent = ["最近", poolTime(card.lastRunAt), result || "暂无结果"].filter(Boolean).join(" ");
    item.append(head, el("small", "", facts.join(" · ")),
      el("small", "", "优先级 " + card.priority + " · 动态分 " + card.score));
    const strategy = [card.strategy, card.strategyReason].filter(Boolean).join(" · ");
    if (strategy) item.append(el("small", "ia-pool-strategy", "人设策略 · " + strategy));
    if (card.reason && card.reason !== card.lastResult && card.reason !== status) item.append(el("small", "", card.reason));
    item.append(el("small", "", recent));
    return item;
  }

  // Only the read-only account cards change on refresh. Keep filters and rule links focused.
  function poolFamily(family) {
    const section = el("section", "ia-pool-family");
    section.dataset.family = family.id;
    const heading = el("div", "ia-pool-family-head");
    const title = el("h4", "");
    heading.append(title, ruleLink(family.anchor, family.label));
    const entries = el("div", "ia-pool-entries");
    section.append(heading, entries);
    function update(cards, now) {
      const rows = cards.filter(card => card.family.id === family.id);
      section.hidden = !rows.length;
      title.textContent = family.label + " · " + rows.length + " 项策略";
      entries.replaceChildren(...rows.map(card => poolCard(card, now)));
    }
    return { section, update };
  }

  function poolGroups(list) {
    const { CATEGORIES, MAINTAIN, TASK_FAMILIES } = root.InteractionTaxonomy;
    return [...CATEGORIES, MAINTAIN, { id: "unknown", label: "未分类" }].map(category => {
      const { id } = category;
      const extra = !CATEGORIES.includes(category);
      const label = id === MAINTAIN.id ? "账号维护" : category.label;
      const sense = id === "sense";
      const row = el("section", extra ? "ia-pool-extra" : "ia-pool-category");
      row.dataset.category = id;
      const title = el("strong", "ia-pool-title", label);
      const body = el("div", "ia-pool-families");
      const families = TASK_FAMILIES.filter(family => family.categoryId === id).map(poolFamily);
      if (sense) body.append(el("small", "", "读帖、选择互动对象，作为互动前的准备"));
      else body.append(...families.map(family => family.section));
      row.append(title, body);
      list.append(row);

      function update(cards, selected, now) {
        row.hidden = sense ? selected !== id : !cards.length;
        if (sense) return;
        for (const family of families) family.update(cards, now);
        if (id === "unknown") body.replaceChildren(...cards.map(card => poolCard(card, now)));
      }
      return { id, label, extra, update };
    });
  }

  // Stable buttons keep keyboard focus when a new snapshot changes the counts.
  function poolChoices(label, entries, change) {
    const element = el("div", "ia-pool-choices");
    element.setAttribute("role", "group");
    element.setAttribute("aria-label", label);
    let selected = "";
    const options = entries.map(([id, name]) => {
      const node = button("", name, () => {
        selected = id;
        change();
      });
      const count = el("b", "");
      node.append(el("span", "", name), count);
      element.append(node);
      return { id, name, node, count };
    });
    function update(rows, matches) {
      for (const { id, node, name, count } of options) {
        const n = id ? rows.filter(row => matches(row, id)).length : rows.length;
        node.hidden = (id === "unknown" || id === "maintain") && !n && selected !== id;
        node.setAttribute("aria-pressed", String(selected === id));
        count.textContent = id === "sense" ? "◎" : String(n);
        node.setAttribute("aria-label", name + (id === "sense" ? "，互动准备" : "，" + n + " 项"));
      }
    }
    return { element, update, get value() { return selected; } };
  }

  // A read-only view of this browser profile. Each platform retains its own task controls.
  function taskPoolView() {
    const element = el("section", "ia-pool");
    element.setAttribute("aria-label", "统一任务池");
    const filters = el("div", "ia-pool-filters");
    function change() {
      paint();
      list.scrollTop = 0;
    }
    function filter(name) {
      const node = el("select", "");
      node.setAttribute("aria-label", "按" + name + "筛选");
      node.onchange = () => {
        if (node === platform.node) account.node.value = "";
        change();
      };
      filters.append(node);
      let signature = "";
      function update(entries) {
        const choices = [["", "全部" + name], ...new Map(entries)];
        const next = JSON.stringify(choices);
        if (signature === next) return;
        signature = next;
        const selected = node.value;
        node.replaceChildren(...choices.map(([value, text]) => {
          const option = el("option", "", text);
          option.value = value;
          return option;
        }));
        node.value = choices.some(([key]) => key === selected) ? selected : "";
      }
      return { node, update };
    }
    const platform = filter("平台"), account = filter("账号");
    const status = el("div", "ia-head");
    const counts = el("small", "", "正在读取任务池…");
    counts.setAttribute("role", "status");
    const reload = button("刷新", "刷新统一任务池", () => refresh(true));
    const updated = el("small", "ia-pool-time");
    status.append(el("strong", "", "统一任务池"), updated, reload);
    const focus = el("div", "ia-pool-focus");
    focus.setAttribute("role", "status");
    focus.hidden = true;
    const decision = el("small", "ia-pool-decision");
    const list = el("div", "ia-pool-list");
    list.tabIndex = 0;
    list.setAttribute("role", "region");
    list.setAttribute("aria-label", "按动作分类的任务和账号策略");
    const groups = poolGroups(list);
    const action = poolChoices("按动作筛选", [["", "全部"], ...groups.map(g => [g.id, g.label])], change);
    const states = poolChoices("按状态筛选", [["", "全部状态"], ["active", "执行中"], ["ready", "可执行"], ["waiting", "等待中"]], change);
    states.element.classList.add("ia-pool-states");
    filters.hidden = decision.hidden = list.hidden = action.element.hidden = states.element.hidden = true;
    element.append(status, focus, decision, action.element, filters, states.element, counts, list);

    let cards = [], latest, generatedAt, lastRequest = 0, signature = "";
    const accountKey = card => JSON.stringify([card.platform, card.account]);
    function paint() {
      filters.hidden = !cards.length;
      platform.update(Object.entries(poolPlatforms));
      const scope = cards.filter(card => !platform.node.value || platform.node.value === card.platform);
      const identities = scope.map(card => [accountKey(card), poolAccount(card)]);
      // A refresh must not silently switch an account filter to a different login.
      if (account.node.value && !identities.some(([key]) => key === account.node.value)) {
        identities.push([account.node.value, "所选账号已离线"]);
      }
      account.update(identities);
      const scoped = scope.filter(card => !account.node.value || account.node.value === accountKey(card));
      action.element.hidden = !cards.length;
      action.update(scoped, (card, id) => card.family.categoryId === id);
      const selectedId = action.value;
      const matching = scoped.filter(card => !selectedId || selectedId === card.family.categoryId);
      states.element.hidden = !cards.length || selectedId === "sense";
      states.update(matching, (card, id) => poolState(card) === id);
      const visible = matching.filter(card => !states.value || poolState(card) === states.value)
        .sort((a, b) => poolRank(a) - poolRank(b) || b.score - a.score);
      const first = visible[0];
      focus.hidden = !first;
      if (first) {
        focus.dataset.state = poolState(first);
        let lead, detail;
        if (first.active || poolReady(first)) {
          lead = (first.active ? poolStatus(first) : "可执行 · 最高分") + " · " + first.label;
          detail = [poolAccount(first), first.strategy].filter(Boolean).join(" · ");
        } else {
          // A cooldown ending is not a dispatch promise. Summarize the actual blockers.
          const reasons = new Map();
          for (const card of visible) {
            const reason = poolStatus(card);
            reasons.set(reason, (reasons.get(reason) || 0) + 1);
          }
          const [reason, count] = [...reasons].sort((a, b) => b[1] - a[1])[0];
          const cooling = visible.filter(card => poolStatus(card) === "冷却中" && card.nextAt > generatedAt)
            .sort((a, b) => a.nextAt - b.nextAt)[0];
          lead = count + " 项 · " + reason;
          detail = cooling ? cooling.label + " 最早于 " + poolTime(cooling.nextAt) + " 结束冷却"
            : "当前范围内暂无可执行任务";
        }
        focus.replaceChildren(el("strong", "", lead), el("small", "", detail));
      }
      const selected = latest && visible.find(card => card.key === latest.key);
      decision.hidden = !selected;
      decision.textContent = selected ? ["最近调度", poolTime(latest.at), poolSources[latest.source], poolAccount(selected),
        latest.label || selected.label].filter(Boolean).join(" · ") : "";
      const next = JSON.stringify([cards.length > 0, selectedId, visible,
        visible.map(card => card.nextAt > generatedAt)]);
      if (signature === next) return;
      signature = next;
      let interactions = 0;
      const extras = [];
      for (const group of groups) {
        const matches = visible.filter(card => card.family.categoryId === group.id);
        group.update(matches, selectedId, generatedAt);
        if (!group.extra) interactions += matches.length;
        else if (matches.length) extras.push(group.label + " " + matches.length + " 项");
      }
      counts.hidden = Boolean(visible.length && !extras.length);
      if (selectedId === "sense") counts.textContent = "感知不单独排班";
      else if (!visible.length) counts.textContent = cards.length ? "没有符合筛选条件的任务" : "暂无任务";
      else counts.textContent = [
        interactions && "互动 " + interactions + " 项", ...extras
      ].filter(Boolean).join(" · ");
      list.hidden = !visible.length && selectedId !== "sense";
    }

    // Reuse the board's refresh cycle, even if its daily totals haven't changed.
    async function refresh(force = false) {
      if (document.hidden || reload.disabled || (!force && Date.now() - lastRequest < 15000)
        || element.isConnected === false || element.checkVisibility?.() === false) return;
      lastRequest = Date.now();
      reload.disabled = true;
      try {
        const response = await root.chrome.runtime.sendMessage({ type: "xrc-task-pool-snapshot" });
        const pool = response?.pool;
        if (!response?.ok || !Array.isArray(pool?.cards)) throw new Error();
        cards = pool.cards.filter(card => card && Object.hasOwn(poolPlatforms, card.platform)).map(card => ({
          ...card, family: root.InteractionTaxonomy.taskFamily(card.platform, card.taskId) || { categoryId: "unknown" }
        }));
        latest = pool.decision;
        generatedAt = pool.generatedAt;
        paint();
        updated.textContent = "更新于 " + poolTime(generatedAt) + " · 北京时间";
      } catch {
        updated.textContent = generatedAt ? "更新失败，仍显示 " + poolTime(generatedAt) + " 的记录" : "请重试或重新加载页面";
        if (!generatedAt) counts.textContent = "任务池读取失败";
      } finally {
        reload.disabled = false;
      }
    }
    return { element, refresh };
  }

  function create({ metrics, element = el("section", ""), summaryClass = "", statClass = "", format = String, onDate, platform }) {
    const extra = Array.from(element.children);
    element.classList.add("ia-board");
    const pool = Object.hasOwn(poolPlatforms, platform) ? taskPoolView() : null;
    element.setAttribute("aria-label", pool ? "数据统计和统一任务池" : "数据统计");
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
    const identity = el("small", "ia-note");
    identity.setAttribute("aria-label", "当前登录账号");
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
    const totals = el("div", "ia-totals");
    const coverage = el("small", "");
    const cumulative = el("div", "ia-counts " + summaryClass);
    totals.append(coverage, cumulative);
    const allDays = button("累计", "累计统计", () => {
      open(false);
      showTotals(!daily.hidden);
    });
    function showTotals(value) {
      daily.hidden = hint.hidden = date.hidden = value;
      totals.hidden = !value;
      allDays.setAttribute("aria-pressed", String(value));
      today.disabled = !value && !selected;
    }
    head.append(allDays);
    showTotals(false);
    element.replaceChildren(head, pop, identity, daily, hint, totals, ...extra, ...(pool ? [pool.element] : []));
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
      showTotals(false);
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
        const recorded = Boolean(days[key]);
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
      const { day, total, dates } = report(days, key, metrics);
      date.textContent = key;
      today.disabled = !daily.hidden && !selected;
      cards(daily, day, false);
      cards(cumulative, total, true);
      const caption = scope || "未识别登录账号";
      coverage.textContent = "累计统计 · " + caption + " " + dates.length + " 天有记录";
      hint.textContent = (day ? "本机记录 · 北京时间" : "当日暂无本机记录 · 北京时间") + note;
      if (!pop.hidden) calendar();
      onDate?.(key);
    }
    // Only the current session can select a report. Unattributed legacy totals stay in storage.
    function update(rows, account, detail = "") {
      pool?.refresh();
      const id = accountId(account);
      const current = id === "@" || /^@(default|unknown)$/i.test(id) ? "" : id;
      const scoped = {};
      if (current) {
        for (const [date, row] of Object.entries(rows || {})) {
          for (const [owner, counts] of Object.entries(row.accounts || {})) {
            if (owner.toLowerCase() !== current.toLowerCase()) continue;
            const values = scoped[date] ||= {};
            for (const [metric] of metrics) values[metric] = (values[metric] || 0) + (Number(counts[metric]) || 0);
          }
        }
      }
      const sig = JSON.stringify([dayKey(), scoped, current, detail]);
      if (sig === signature) return;
      signature = sig;
      if (scope !== current) {
        selected = "";
        showTotals(false);
        pop.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
      }
      days = scoped;
      scope = current;
      identity.textContent = current ? "当前账号 " + current : "未识别登录账号";
      note = detail;
      paint();
    }
    return { element, update, get date() { return selected || dayKey(); }, get total() { return report(days, "", metrics).total; }, error(message) { update({}, ""); signature = ""; hint.textContent = message; } };
  }

  const api = { dayKey, accountId, addAccount, record, report, create, taskCards, ruleLink };
  root.PlatformBoard = api;
  if (typeof module !== "undefined") module.exports = api;
})(globalThis);
