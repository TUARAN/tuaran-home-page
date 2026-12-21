CREATE TABLE IF NOT EXISTS checks (
  started INTEGER PRIMARY KEY,
  finished INTEGER,
  source TEXT NOT NULL DEFAULT 'cloud',
  report TEXT
);
