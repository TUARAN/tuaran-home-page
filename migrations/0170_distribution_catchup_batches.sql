-- 补发任务按批次隔离；每批内 catchup_order 独立 1..N。
CREATE TABLE distribution_catchup_batches (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

ALTER TABLE distribution_jobs ADD COLUMN catchup_batch_id TEXT REFERENCES distribution_catchup_batches(id);

INSERT INTO distribution_catchup_batches (id, title, note, status, created_at, updated_at)
VALUES (
  '00000000-0000-4000-a000-000000000001',
  '近期译稿补发（首批）',
  '由 migration 0170 自历史 catchup_order 回填',
  'active',
  COALESCE((SELECT MIN(created_at) FROM distribution_jobs WHERE catchup_order IS NOT NULL), 0),
  COALESCE((SELECT MAX(updated_at) FROM distribution_jobs WHERE catchup_order IS NOT NULL), 0)
);

UPDATE distribution_jobs
SET catchup_batch_id = '00000000-0000-4000-a000-000000000001'
WHERE catchup_order IS NOT NULL;

DROP INDEX IF EXISTS distribution_catchup_order;
CREATE UNIQUE INDEX distribution_catchup_batch_order ON distribution_jobs(catchup_batch_id, catchup_order)
  WHERE catchup_order IS NOT NULL AND catchup_batch_id IS NOT NULL;