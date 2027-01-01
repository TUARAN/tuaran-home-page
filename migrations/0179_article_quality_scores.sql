-- 多模态译文助手 / 文章评分助手写入的质量分。仅站长侧 API 读取，不进公开索引。
CREATE TABLE IF NOT EXISTS article_quality_scores (
  content_key TEXT PRIMARY KEY,
  rubric_version TEXT NOT NULL,
  total_score INTEGER NOT NULL CHECK (total_score >= 0 AND total_score <= 100),
  dimensions_json TEXT NOT NULL,
  rater_label TEXT NOT NULL DEFAULT '文章评分助手',
  rater_model TEXT NOT NULL DEFAULT '',
  rated_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_article_quality_scores_rubric_rated
  ON article_quality_scores (rubric_version, rated_at DESC);