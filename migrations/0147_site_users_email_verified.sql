-- 用户目录：邮箱注册/Supabase 邮箱的确认状态（供后台识别「已登录未验证」）
-- NULL：非邮箱登录或历史数据未回填；0：未确认；>0：确认时间戳（毫秒）
ALTER TABLE site_users ADD COLUMN email_verified_at INTEGER;

UPDATE site_users
   SET email_verified_at = 0
 WHERE lower(provider) IN ('email', 'supabase')
   AND email_verified_at IS NULL;