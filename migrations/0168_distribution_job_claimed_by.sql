-- 任务台统一认领：记录实际认领方，与建单 invoked_by / created_by 解耦。
ALTER TABLE distribution_jobs ADD COLUMN claimed_by TEXT NOT NULL DEFAULT '';