-- 用户自助注销：记录注销时刻与邮箱/身份可再次占用时间（默认 7 天后）

ALTER TABLE site_users ADD COLUMN deactivated_at INTEGER;
ALTER TABLE site_users ADD COLUMN email_reusable_at INTEGER;

CREATE INDEX IF NOT EXISTS idx_site_users_deactivated
  ON site_users (deactivated_at)
  WHERE deactivated_at IS NOT NULL;