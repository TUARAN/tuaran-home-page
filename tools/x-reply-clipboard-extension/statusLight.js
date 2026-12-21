(function (root) {
  "use strict";

  // 顶部状态灯与整框状态边共用这一份计算：风控冷却、页签角色、零运行预警、异常重试、卡死和每日计划闸门。
  // 纯函数，只读入状态快照，不碰 DOM，方便单测。X、掘金、小红书、CSDN 都从这里取颜色。
  const LEVELS = Object.freeze({
    ok: { rank: 0, label: "正常" },
    warn: { rank: 1, label: "注意" },
    pause: { rank: 2, label: "暂停" },
    stuck: { rank: 3, label: "卡住" }
  });

  // 整框状态边：绿·流动 / 黄 / 红 / 灰。红包含卡死和平台限制暂停。
  const FRAMES = Object.freeze({
    running: { label: "自动运行中" },
    warn: { label: "有预警" },
    stuck: { label: "需要处理" },
    idle: { label: "未排班" }
  });

  // 卡死阈值：到期任务多久没拉起执行页、运行中的任务多久没有进度回报。
  const STUCK_DUE_MS = 5 * 60 * 1000;
  const STUCK_PROGRESS_MS = 10 * 60 * 1000;

  function minutesLeft(until, now) {
    return Math.max(1, Math.ceil((Number(until) - now) / 60000));
  }

  function minutesSince(at, now) {
    return Math.max(1, Math.floor((now - Number(at)) / 60000));
  }

  function stuckReasons(input, now) {
    const reasons = [];
    if (input.stalled) reasons.push({ level: "stuck", text: String(input.stalled) });
    if (!input.scheduleEnabled) return reasons;
    const running = input.running;
    const progressAt = Number(running?.lastProgressAt) || 0;
    if (running && progressAt > 0 && now - progressAt >= STUCK_PROGRESS_MS) {
      reasons.push({ level: "stuck", text: `「${running.label || "当前任务"}」已 ${minutesSince(progressAt, now)} 分钟没有进度` });
    }
    const dueSince = Number(input.due?.since) || 0;
    if (!running && dueSince > 0 && now - dueSince >= STUCK_DUE_MS) {
      reasons.push({ level: "stuck", text: `「${input.due.label || "到期任务"}」到期 ${minutesSince(dueSince, now)} 分钟仍未开始` });
    }
    if (input.startFailed) reasons.push({ level: "stuck", text: String(input.startFailed) });
    return reasons;
  }

  function compute(input = {}) {
    const now = Number(input.now) || Date.now();
    const reasons = [...stuckReasons(input, now)];
    const cooldowns = (input.riskCooldowns || [])
      .map(Number)
      .filter((until) => Number.isFinite(until) && until > now);
    if (cooldowns.length) {
      reasons.push({ level: "pause", text: `风控冷却中，约 ${minutesLeft(Math.max(...cooldowns), now)} 分钟后恢复` });
    } else if (input.riskPaused) {
      reasons.push({ level: "pause", text: "触发风控，任务已暂停" });
    }
    if (input.spectatorText) reasons.push({ level: "warn", text: String(input.spectatorText) });
    for (const alert of input.idleAlerts || []) {
      reasons.push({ level: "warn", text: `${alert.label || "任务"} · ${alert.windowLabel || "本时段"}零运行` });
    }
    for (const text of input.warnings || []) {
      if (text) reasons.push({ level: "warn", text: String(text) });
    }
    const errors = Number(input.errors) || 0;
    if (errors > 0) reasons.push({ level: "warn", text: `当前任务 ${errors} 次异常/重试` });
    if (input.dailyGate) reasons.push({ level: "ok", text: String(input.dailyGate) });

    const top = reasons.reduce((best, item) => (LEVELS[item.level].rank > LEVELS[best].rank ? item.level : best), "ok");
    const headline = reasons.find((item) => item.level === top);
    const idle = input.scheduleEnabled ? "排班运行中" : "待命";
    return {
      level: top,
      label: LEVELS[top].label,
      reason: headline?.text || idle,
      reasons
    };
  }

  // 掘金、小红书、CSDN 的后台排班都写同一种快照：{ activeTask, running, activeAt, dispatchedAt, waiting }。
  // 统一翻成 compute 的输入，三个平台不各写一份判断。
  function siteFrame(scheduler = {}, options = {}) {
    const scheduleEnabled = Boolean(options.scheduleEnabled);
    const labels = options.labels || {};
    const label = labels[scheduler.activeTask] || scheduler.activeTask || "当前任务";
    const model = compute({
      now: options.now,
      scheduleEnabled,
      running: scheduler.running && scheduler.activeTask ? { label, lastProgressAt: Number(scheduler.activeAt) || 0 } : null,
      due: !scheduler.running && scheduler.activeTask && scheduler.dispatchedAt ? { label, since: Number(scheduler.dispatchedAt) } : null,
      warnings: [scheduleEnabled ? scheduler.waiting : "", ...(options.warnings || [])],
      errors: options.errors
    });
    return { model, frame: frameOf(model, scheduleEnabled) };
  }

  // 由灯的级别推出整框颜色：多条件同时成立取最严重，红 > 黄 > 绿 > 灰。
  function frameOf(model, scheduleEnabled) {
    const level = model?.level || "ok";
    if (level === "stuck" || level === "pause") return "stuck";
    if (level === "warn") return "warn";
    return scheduleEnabled ? "running" : "idle";
  }

  // 给面板根节点写上 data-frame，四个平台共用同一组 CSS。
  function paintFrame(panel, frame, reason) {
    if (!panel?.setAttribute) return;
    const state = FRAMES[frame] ? frame : "idle";
    if (panel.getAttribute("data-frame") !== state) panel.setAttribute("data-frame", state);
    const title = reason ? `${FRAMES[state].label}：${reason}` : FRAMES[state].label;
    if (panel.getAttribute("data-frame-reason") !== title) panel.setAttribute("data-frame-reason", title);
  }

  const api = { LEVELS, FRAMES, STUCK_DUE_MS, STUCK_PROGRESS_MS, compute, frameOf, paintFrame, siteFrame };
  root.XrcStatusLight = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
