-- 分发回报次数（#717）：同一平台每回报一次 +1，未成功的平台需自主重试后任务才能收尾。
ALTER TABLE distribution_job_results ADD COLUMN attempts INTEGER NOT NULL DEFAULT 1;
