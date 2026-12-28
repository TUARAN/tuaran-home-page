CREATE TABLE IF NOT EXISTS reset_tasks (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  worker TEXT,
  title TEXT NOT NULL,
  criteria TEXT NOT NULL,
  budget INTEGER NOT NULL CHECK (budget BETWEEN 1 AND 99999),
  deadline INTEGER NOT NULL,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open','claimed','submitted','accepted','cancelled')),
  delivery TEXT
);
CREATE INDEX IF NOT EXISTS reset_board ON reset_tasks(status, deadline);
CREATE INDEX IF NOT EXISTS reset_owner ON reset_tasks(owner, updated);
CREATE INDEX IF NOT EXISTS reset_worker ON reset_tasks(worker, updated);
