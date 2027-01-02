(function (root) {
  "use strict";
  const taxonomy = root.InteractionTaxonomy || (typeof require === "function" ? require("../actionTaxonomy.js") : null);

  const SETTINGS_KEY = "xhsiaTasks";
  const STATE_KEY = "xhsiaTaskState";
  const SCHEDULER_KEY = "xhsiaScheduler";
  const TASKS = [
    {
      id: "comment", category: taxonomy.labelOf("xiaohongshu", "comment"),
      label: "评论推荐页",
      ruleId: "xhs-comment",
      page: "https://www.xiaohongshu.com/explore",
      hasPace: true,
      defaultPace: "medium"
    },
    {
      id: "poster", category: taxonomy.labelOf("xiaohongshu", "poster"),
      label: "发布笔记",
      ruleId: "xhs-poster",
      page: "https://creator.xiaohongshu.com/publish/publish?from=menu&target=image",
      hasPace: true,
      defaultPace: "medium"
    },
    {
      id: "private", category: taxonomy.labelOf("xiaohongshu", "private"),
      label: "调整笔记可见",
      ruleId: "xhs-private",
      page: "https://creator.xiaohongshu.com/new/note-manager",
      hasPace: false
    }
  ];

  function defaultSettings() {
    return {
      ...taxonomy.scheduleDefaults(TASKS),
      pace: { comment: "medium", poster: "medium" }
    };
  }

  function normalizeSettings(raw) {
    const base = defaultSettings();
    const value = raw && typeof raw === "object" ? raw : {};
    return {
      ...taxonomy.scheduleDefaults(TASKS, value),
      pace: {
        comment: String(value.pace?.comment || base.pace.comment),
        poster: String(value.pace?.poster || base.pace.poster)
      }
    };
  }

  function disableAll(raw) {
    return normalizeSettings({ ...raw, scheduleEnabled: false });
  }

  function normalizeState(raw) {
    const value = raw && typeof raw === "object" ? raw : {};
    const readTask = (id) => ({
      nextAt: Math.max(0, Number(value[id]?.nextAt) || 0),
      lastRunAt: Math.max(0, Number(value[id]?.lastRunAt) || 0),
      lastResult: String(value[id]?.lastResult || ""),
      ...(id === "poster" && value[id]?.needsReview ? {
        needsReview: true, reviewId: String(value[id].reviewId || ""), reviewAccount: String(value[id].reviewAccount || "")
      } : {})
    });
    return {
      comment: readTask("comment"),
      poster: readTask("poster"),
      private: readTask("private")
    };
  }

  function taskById(id) {
    return TASKS.find((task) => task.id === id) || null;
  }

  function nextDueTask({ settings, state, now = Date.now(), prefer = "" } = {}) {
    const normalized = normalizeSettings(settings);
    const taskState = normalizeState(state);
    const ids = TASKS.map((task) => task.id);
    const isDue = (id) => normalized.enabled[id] && !taskState[id].needsReview && now >= taskState[id].nextAt;
    if (prefer && ids.includes(prefer) && isDue(prefer)) return prefer;
    return ids.find(isDue) || "";
  }

  const api = {
    SETTINGS_KEY,
    STATE_KEY,
    SCHEDULER_KEY,
    TASKS,
    defaultSettings,
    normalizeSettings,
    disableAll,
    normalizeState,
    taskById,
    nextDueTask
  };

  if (typeof module === "object" && module.exports) module.exports = api;
  root.XhsInteractionTasks = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
