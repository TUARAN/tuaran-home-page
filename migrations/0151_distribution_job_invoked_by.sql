-- 分发任务的调用者：与执行者（智能体 · 模型）区分。
ALTER TABLE distribution_jobs ADD COLUMN invoked_by TEXT NOT NULL DEFAULT 'owner_manual';
-- 已有任务：计划时间明显晚于创建时间的，视为 Grokbot 定时建单。
UPDATE distribution_jobs
SET invoked_by = 'grokbot_schedule'
WHERE planned_at > created_at + 60000;