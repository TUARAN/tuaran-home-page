-- 分发任务台账：Grok Bot 的模型统一记 grok-bot-default，不再记 unknown / 未知 / 不知道。
UPDATE distribution_jobs
SET agent_model = 'grok-bot-default'
WHERE LOWER(TRIM(agent_client)) LIKE '%grok%bot%'
  AND (
    TRIM(agent_model) = ''
    OR LOWER(TRIM(agent_model)) IN ('unknown', 'default')
    OR TRIM(agent_model) IN ('未知', '不知道', '默认', '默认模型')
  );

UPDATE distribution_job_results
SET model = 'grok-bot-default'
WHERE LOWER(TRIM(agent)) LIKE '%grok%bot%'
  AND (
    TRIM(model) = ''
    OR LOWER(TRIM(model)) IN ('unknown', 'default')
    OR TRIM(model) IN ('未知', '不知道', '默认', '默认模型')
  );

UPDATE distribution_job_retros
SET model = 'grok-bot-default'
WHERE LOWER(TRIM(agent)) LIKE '%grok%bot%'
  AND (
    TRIM(model) = ''
    OR LOWER(TRIM(model)) IN ('unknown', 'default')
    OR TRIM(model) IN ('未知', '不知道', '默认', '默认模型')
  );

UPDATE distribution_job_events
SET model = 'grok-bot-default'
WHERE LOWER(TRIM(agent)) LIKE '%grok%bot%'
  AND (
    TRIM(model) = ''
    OR LOWER(TRIM(model)) IN ('unknown', 'default')
    OR TRIM(model) IN ('未知', '不知道', '默认', '默认模型')
  );
