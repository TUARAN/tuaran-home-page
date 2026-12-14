-- 搜索效果反馈闭环（Issue #900）
-- pages：每个来源每个 URL 当前窗口的曝光、点击、CTR 与平均排名。
-- issues：Bing 抓取问题。纯 301/302 不生成待审核任务。
-- tasks：高曝光低点击和索引异常。采纳或搁置后不自动改标题、摘要或索引策略。
CREATE TABLE IF NOT EXISTS search_feedback_syncs (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  status TEXT NOT NULL,
  window_start TEXT NOT NULL DEFAULT '',
  window_end TEXT NOT NULL DEFAULT '',
  page_count INTEGER NOT NULL DEFAULT 0,
  issue_count INTEGER NOT NULL DEFAULT 0,
  error TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_search_feedback_syncs_source
  ON search_feedback_syncs(source, created_at DESC);

CREATE TABLE IF NOT EXISTS search_feedback_pages (
  source TEXT NOT NULL,
  url TEXT NOT NULL,
  page_type TEXT NOT NULL,
  clicks INTEGER NOT NULL DEFAULT 0,
  impressions INTEGER NOT NULL DEFAULT 0,
  ctr REAL NOT NULL DEFAULT 0,
  position REAL NOT NULL DEFAULT 0,
  window_start TEXT NOT NULL DEFAULT '',
  window_end TEXT NOT NULL DEFAULT '',
  fetched_at INTEGER NOT NULL,
  PRIMARY KEY (source, url)
);

CREATE TABLE IF NOT EXISTS search_feedback_issues (
  source TEXT NOT NULL,
  url TEXT NOT NULL,
  http_code INTEGER NOT NULL DEFAULT 0,
  issue_mask INTEGER NOT NULL DEFAULT 0,
  reasons TEXT NOT NULL DEFAULT '',
  fetched_at INTEGER NOT NULL,
  PRIMARY KEY (source, url)
);

CREATE TABLE IF NOT EXISTS search_feedback_tasks (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  page_type TEXT NOT NULL,
  kind TEXT NOT NULL,
  source TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  metrics_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_search_feedback_tasks_identity
  ON search_feedback_tasks(kind, source, url);
