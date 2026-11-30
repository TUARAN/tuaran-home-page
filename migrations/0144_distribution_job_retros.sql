-- 分发任务复盘与拒绝事件（#743）。
-- events：智能体凭有效 token 请求、被接口以 400 拒绝时记一条（拒绝码、平台、执行者），作为复盘的客观信号。
-- retros：每个任务一份执行者复盘，收尾前必交（RETRO_REQUIRED），可重复提交覆盖。
CREATE TABLE IF NOT EXISTS distribution_job_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id TEXT NOT NULL,
  platform_id TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL DEFAULT '',
  code TEXT NOT NULL,
  agent TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_distribution_job_events_job ON distribution_job_events(job_id, created_at);
CREATE TABLE IF NOT EXISTS distribution_job_retros (
  job_id TEXT PRIMARY KEY,
  agent TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  issues_json TEXT NOT NULL DEFAULT '[]',
  suggestions_json TEXT NOT NULL DEFAULT '{}',
  note_feedback_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
