-- X 插件执行告警上云：启动未确认、重试耗尽、自动修复、限流等调度失败。
-- 插件本机只留 80 条；这里按 (device_id, id) 幂等，同一告警再次出现只更新次数与时间。
CREATE TABLE IF NOT EXISTS x_extension_alerts (
  device_id TEXT NOT NULL,
  id TEXT NOT NULL,
  account_handle TEXT NOT NULL DEFAULT '',
  task TEXT NOT NULL,
  kind TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  attempts INTEGER NOT NULL DEFAULT 0,
  count INTEGER NOT NULL DEFAULT 1,
  extension_version TEXT NOT NULL DEFAULT '',
  occurred_at INTEGER NOT NULL,
  received_at INTEGER NOT NULL,
  PRIMARY KEY (device_id, id)
);

CREATE INDEX IF NOT EXISTS idx_x_extension_alerts_recent
  ON x_extension_alerts(occurred_at DESC);
