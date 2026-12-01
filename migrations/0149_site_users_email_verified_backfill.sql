-- 邮箱确认状态回填（在 0147 列与默认 0 之后执行）
-- 1) 旧 D1 email_users 正本：抄 verified 时间戳
-- 2) 切 Supabase 前已在站内登录过的存量邮箱用户：按 last_seen_at 标为已确认（不重发确认信）
-- 新注册用户仍由 recordUserLogin 写 0 或确认时间，不受本迁移影响（一次性 UPDATE）

UPDATE site_users
   SET email_verified_at = (
     SELECT e.email_verified_at
       FROM email_users e
      WHERE e.email_verified_at > 0
        AND (site_users.id = e.id OR lower(site_users.email) = lower(e.email))
      LIMIT 1
   )
 WHERE lower(provider) IN ('email', 'supabase')
   AND (email_verified_at IS NULL OR email_verified_at = 0)
   AND EXISTS (
     SELECT 1
       FROM email_users e
      WHERE e.email_verified_at > 0
        AND (site_users.id = e.id OR lower(site_users.email) = lower(e.email))
   );

UPDATE site_users
   SET email_verified_at = last_seen_at
 WHERE lower(provider) IN ('email', 'supabase')
   AND (email_verified_at IS NULL OR email_verified_at = 0)
   AND login_count > 0
   AND last_seen_at > 0;