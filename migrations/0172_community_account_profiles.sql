-- 非 X 平台账号现场：记录插件实际登录账号的资料与粉丝/关注数，允许多个账号并存。
CREATE TABLE IF NOT EXISTS community_account_profiles (
  platform TEXT NOT NULL,
  account_handle TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  profile_url TEXT NOT NULL DEFAULT '',
  followers INTEGER,
  following INTEGER,
  observed_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (platform, account_handle)
);

CREATE INDEX IF NOT EXISTS idx_community_account_profiles_platform
  ON community_account_profiles(platform, observed_at DESC);
