-- X 大互动：动作效果回查（#939）。日报只记做了多少次，这里补上做完换回了什么。
-- 三项指标：净增粉、7 日回关率、评论被回复率。数据由插件在已打开的 X 页面上读 DOM 得到，不额外请求 X。

-- 动作产出的内容 ID：评论成功后 X 提示里的新帖 ID。target_id 仍是被评论的原帖或被关注的账号。
ALTER TABLE community_action_events ADD COLUMN result_id TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_community_action_events_result
  ON community_action_events(account_handle, result_id)
  WHERE result_id != '';

-- 账号粉丝数快照：每账号每个北京时间自然日一行，同日以最后一次读数为准。
CREATE TABLE IF NOT EXISTS x_follower_snapshots (
  account_handle TEXT NOT NULL,
  snapshot_date TEXT NOT NULL,
  followers INTEGER NOT NULL,
  following INTEGER,
  device_id TEXT NOT NULL DEFAULT '',
  observed_at INTEGER NOT NULL,
  PRIMARY KEY (account_handle, snapshot_date)
);

-- 在自己的粉丝列表里看到过的账号。first_seen_at 用来判断主动关注之后 7 天内是否回关。
CREATE TABLE IF NOT EXISTS x_follower_sightings (
  account_handle TEXT NOT NULL,
  follower_handle TEXT NOT NULL,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  PRIMARY KEY (account_handle, follower_handle)
);

-- 插件发出的评论后来的公开数据。同一条评论多次读到时，回复数和点赞数取最大值。
CREATE TABLE IF NOT EXISTS x_post_outcomes (
  account_handle TEXT NOT NULL,
  post_id TEXT NOT NULL,
  posted_at INTEGER NOT NULL DEFAULT 0,
  replies INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  first_observed_at INTEGER NOT NULL,
  observed_at INTEGER NOT NULL,
  PRIMARY KEY (account_handle, post_id)
);
