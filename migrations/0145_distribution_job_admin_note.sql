-- 分发任务站长备注（仅后台可见，不进入智能体领取与回报）。
ALTER TABLE distribution_jobs ADD COLUMN admin_note TEXT NOT NULL DEFAULT '';