(function (root) {
  "use strict";

  const SETTINGS_KEY = "xhsiaTasks";
  const STATE_KEY = "xhsiaTaskState";
  const SCHEDULER_KEY = "xhsiaScheduler";
  const TASKS = [
    {
      id: "comment", category: "互动",
      label: "评论推荐页",
      description: "推荐页读取笔记正文和已有评论，生成 12～40 字评论并发送。",
      page: "https://www.xiaohongshu.com/explore",
      hasPace: true,
      defaultPace: "medium"
    },
    {
      id: "poster", category: "发帖",
      label: "发布笔记",
      description: "创作平台发文页用当天或最近 48 小时的 AI 资讯写图文笔记并发布。",
      page: "https://creator.xiaohongshu.com/publish/publish?from=menu&target=image",
      hasPace: true,
      defaultPace: "medium"
    },
    {
      id: "private", category: "管理",
      label: "调整笔记可见",
      description: "笔记管理页按评论和点赞数调整可见范围，每篇保存后重新核验。",
      page: "https://creator.xiaohongshu.com/new/note-manager",
      hasPace: false
    }
  ];

  function defaultSettings() {
    return {
      enabled: { comment: false, poster: false, private: false },
      pace: { comment: "medium", poster: "medium" }
    };
  }

  function normalizeSettings(raw) {
    const base = defaultSettings();
    const value = raw && typeof raw === "object" ? raw : {};
    return {
      enabled: {
        comment: Boolean(value.enabled?.comment),
        poster: Boolean(value.enabled?.poster),
        private: Boolean(value.enabled?.private)
      },
      pace: {
        comment: String(value.pace?.comment || base.pace.comment),
        poster: String(value.pace?.poster || base.pace.poster)
      }
    };
  }

  function normalizeState(raw) {
    const value = raw && typeof raw === "object" ? raw : {};
    const readTask = (id) => ({
      nextAt: Math.max(0, Number(value[id]?.nextAt) || 0),
      lastRunAt: Math.max(0, Number(value[id]?.lastRunAt) || 0),
      lastResult: String(value[id]?.lastResult || "")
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
    const isDue = (id) => normalized.enabled[id] && now >= taskState[id].nextAt;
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
    normalizeState,
    taskById,
    nextDueTask
  };

  if (typeof module === "object" && module.exports) module.exports = api;
  root.XhsInteractionTasks = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
