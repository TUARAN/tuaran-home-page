-- 站长个人专利与优质专利参考库。数据仅由 /api/admin/patents 的站长鉴权接口读写。
CREATE TABLE IF NOT EXISTS patent_records (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL DEFAULT 'mine' CHECK (scope IN ('mine', 'reference')),
  code TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  apply_type TEXT NOT NULL DEFAULT '',
  proposed_at TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT NOT NULL DEFAULT '',
  granted_at TEXT NOT NULL DEFAULT '',
  inventors TEXT NOT NULL DEFAULT '[]',
  owner_role TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  source_path TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_patent_records_scope
  ON patent_records (scope, sort_order, proposed_at DESC);

CREATE INDEX IF NOT EXISTS idx_patent_records_code
  ON patent_records (code);
