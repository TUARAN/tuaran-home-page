-- 分发任务的计划执行时间。已有任务先记成创建时间，列表才能写出「计划执行」。
ALTER TABLE distribution_jobs ADD COLUMN planned_at INTEGER NOT NULL DEFAULT 0;
UPDATE distribution_jobs SET planned_at = created_at WHERE planned_at = 0;
