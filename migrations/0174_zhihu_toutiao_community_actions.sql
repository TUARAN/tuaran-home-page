-- 为知乎、今日头条插件增加设备平台值，并让日计数触发器覆盖两个新平台。
CREATE TABLE community_action_devices_next (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL CHECK (platform IN ('x', 'xhs', 'juejin', 'csdn', 'github', 'zhihu', 'toutiao')),
  extension_version TEXT NOT NULL DEFAULT '',
  account_handle TEXT NOT NULL DEFAULT '',
  last_seen_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

INSERT INTO community_action_devices_next
  (id, platform, extension_version, account_handle, last_seen_at, created_at)
SELECT id, platform, extension_version, account_handle, last_seen_at, created_at
FROM community_action_devices;

DROP TABLE community_action_devices;
ALTER TABLE community_action_devices_next RENAME TO community_action_devices;

CREATE INDEX IF NOT EXISTS idx_community_action_devices_platform_seen
  ON community_action_devices(platform, last_seen_at DESC);

DROP TRIGGER IF EXISTS trg_community_action_daily_counts_insert;

CREATE TRIGGER trg_community_action_daily_counts_insert
AFTER INSERT ON community_action_events
WHEN NEW.platform IN ('x', 'xhs', 'juejin', 'csdn', 'github', 'zhihu', 'toutiao')
BEGIN
  INSERT INTO community_action_daily_counts (platform, report_date, task, result, count)
  VALUES (NEW.platform, date(NEW.occurred_at / 1000, 'unixepoch', '+8 hours'), NEW.task, NEW.result, 1)
  ON CONFLICT(platform, report_date, task, result) DO UPDATE SET count = count + 1;
END;
