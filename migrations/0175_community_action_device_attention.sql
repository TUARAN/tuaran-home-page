-- 监控设备状态分类：账号验证（account-access）、登录失效（login）。空字符串表示正常。
ALTER TABLE community_action_devices ADD COLUMN attention TEXT NOT NULL DEFAULT '';
