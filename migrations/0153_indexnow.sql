-- IndexNow 增量通知（Issue #891）
-- indexnow_url_state：每个 URL 上次成功提交时 sitemap 里的 lastmod，用于去重。
-- indexnow_runs：每次运行的结果。「已提交」只表示 IndexNow 接收了通知，不代表已收录。
CREATE TABLE IF NOT EXISTS indexnow_url_state (
  url TEXT PRIMARY KEY,
  lastmod TEXT NOT NULL DEFAULT '',
  submitted_at INTEGER NOT NULL,
  run_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS indexnow_runs (
  id TEXT PRIMARY KEY,
  trigger TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  sitemap_count INTEGER NOT NULL DEFAULT 0,
  candidate_count INTEGER NOT NULL DEFAULT 0,
  unreachable_count INTEGER NOT NULL DEFAULT 0,
  submitted_count INTEGER NOT NULL DEFAULT 0,
  http_status INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  response_excerpt TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  sample_urls_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_indexnow_runs_created ON indexnow_runs(created_at DESC);
