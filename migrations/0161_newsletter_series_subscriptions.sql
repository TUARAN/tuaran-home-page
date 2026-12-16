-- 系列订阅（#961）：热门页文末按系列订阅，同一邮箱可订多个系列。
-- /api/newsletter 会在首次写入时自建同结构表；本文件用于留档与手动初始化。
CREATE TABLE IF NOT EXISTS newsletter_series_subscriptions (
  email TEXT NOT NULL,
  series_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  source TEXT NOT NULL DEFAULT '',
  user_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  unsubscribed_at INTEGER,
  PRIMARY KEY (email, series_key)
);

CREATE INDEX IF NOT EXISTS idx_newsletter_series_key_status
  ON newsletter_series_subscriptions(series_key, status, created_at DESC);
