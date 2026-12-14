-- X 账号名统一小写：插件关注回执曾按页面原样上报（如 TuaranX），评论回执是小写，
-- 同一账号被按两个统计。服务端写入已改为小写，这里把历史行对齐。
-- 2026-12-14 线上核对：community_action_events 约 2.4k 行、devices / runtime 各 1 行需要改；日报表已全是小写。
UPDATE community_action_events
  SET account_handle = LOWER(account_handle)
  WHERE platform = 'x' AND account_handle != LOWER(account_handle);

UPDATE community_action_devices
  SET account_handle = LOWER(account_handle)
  WHERE platform = 'x' AND account_handle != LOWER(account_handle);

UPDATE x_extension_runtime
  SET account_handle = LOWER(account_handle)
  WHERE account_handle != LOWER(account_handle);

UPDATE OR IGNORE x_extension_daily_reports
  SET account_handle = LOWER(account_handle)
  WHERE account_handle != LOWER(account_handle);
