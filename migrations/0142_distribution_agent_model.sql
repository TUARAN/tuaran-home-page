-- 分发任务回报执行智能体与模型（#711）。逐平台结果记 agent / model，任务级记最近一次回报者。
ALTER TABLE distribution_jobs ADD COLUMN agent_client TEXT NOT NULL DEFAULT '';
ALTER TABLE distribution_jobs ADD COLUMN agent_model TEXT NOT NULL DEFAULT '';
ALTER TABLE distribution_job_results ADD COLUMN agent TEXT NOT NULL DEFAULT '';
ALTER TABLE distribution_job_results ADD COLUMN model TEXT NOT NULL DEFAULT '';
