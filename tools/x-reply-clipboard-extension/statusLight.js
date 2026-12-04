(function (root) {
  "use strict";

  // 顶部状态灯：把风控冷却、页签角色、零运行预警、异常重试和每日计划闸门汇成一盏灯。
  // 纯函数，只读入状态快照，不碰 DOM，方便单测。
  const LEVELS = Object.freeze({
    ok: { rank: 0, label: "正常" },
    warn: { rank: 1, label: "注意" },
    pause: { rank: 2, label: "暂停" }
  });

  function minutesLeft(until, now) {
    return Math.max(1, Math.ceil((Number(until) - now) / 60000));
  }

  function compute(input = {}) {
    const now = Number(input.now) || Date.now();
    const reasons = [];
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

  const api = { LEVELS, compute };
  root.XrcStatusLight = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
