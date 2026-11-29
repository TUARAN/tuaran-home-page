-- 分发任务短文形态（#703）：观点 / 沸点 / 短帖
ALTER TABLE distribution_jobs ADD COLUMN content_shape TEXT NOT NULL DEFAULT 'article';
ALTER TABLE distribution_jobs ADD COLUMN body_text TEXT NOT NULL DEFAULT '';
ALTER TABLE distribution_jobs ADD COLUMN media_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE distribution_jobs ADD COLUMN platform_modes_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE distribution_jobs ADD COLUMN prep_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE distribution_jobs ADD COLUMN append_source_link INTEGER NOT NULL DEFAULT 1;