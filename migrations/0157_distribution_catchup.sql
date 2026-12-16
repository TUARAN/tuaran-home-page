-- 补发计划直接附在分发任务上；每日名额仅保存领取关系。
ALTER TABLE distribution_jobs ADD COLUMN catchup_order INTEGER;
CREATE UNIQUE INDEX distribution_catchup_order ON distribution_jobs(catchup_order) WHERE catchup_order IS NOT NULL;
CREATE TABLE distribution_catchup_days (
  day TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES distribution_jobs(id),
  created_at INTEGER NOT NULL
);
