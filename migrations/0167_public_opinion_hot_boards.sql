-- 舆情监测：平台热榜与热度人物。
-- 每轮 /api/public-opinion/collect 采集六个平台公开热榜后写入；/public-opinion 的「平台热榜」「热度人物」板块读取。
-- 与 public_opinion_posts 分表存放：热榜条目是话题级、没有立场与正文，不参与事件聚类与风险分。

CREATE TABLE IF NOT EXISTS public_opinion_hot_entries (
  board_id TEXT NOT NULL,
  item_key TEXT NOT NULL,
  source_id TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  rank INTEGER NOT NULL DEFAULT 0,
  heat_raw INTEGER NOT NULL DEFAULT 0,
  heat_norm INTEGER NOT NULL DEFAULT 0,
  tag TEXT NOT NULL DEFAULT '',
  people TEXT NOT NULL DEFAULT '[]',
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  peak_rank INTEGER NOT NULL DEFAULT 0,
  prev_rank INTEGER NOT NULL DEFAULT 0,
  appear_count INTEGER NOT NULL DEFAULT 1,
  collected_at INTEGER NOT NULL,
  PRIMARY KEY (board_id, item_key)
);

CREATE INDEX IF NOT EXISTS idx_public_opinion_hot_entries_board_rank
  ON public_opinion_hot_entries (board_id, rank);
CREATE INDEX IF NOT EXISTS idx_public_opinion_hot_entries_last_seen
  ON public_opinion_hot_entries (last_seen_at DESC);

CREATE TABLE IF NOT EXISTS public_opinion_hot_snapshots (
  bucket_at INTEGER NOT NULL,
  board_id TEXT NOT NULL,
  item_key TEXT NOT NULL,
  rank INTEGER NOT NULL DEFAULT 0,
  heat_norm INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket_at, board_id, item_key)
);

CREATE INDEX IF NOT EXISTS idx_public_opinion_hot_snapshots_bucket
  ON public_opinion_hot_snapshots (bucket_at DESC);

INSERT OR IGNORE INTO public_opinion_meta (k, v, updated_at) VALUES
  ('last_hot_collect_at', '0', 0),
  ('last_hot_collect_status', 'never', 0),
  ('last_hot_collect_error', '', 0),
  ('last_hot_collect_count', '0', 0);
