CREATE TABLE IF NOT EXISTS checks (
  started INTEGER PRIMARY KEY,
  finished INTEGER,
  source TEXT NOT NULL DEFAULT 'mac',
  report TEXT
);

CREATE TABLE IF NOT EXISTS dashboard_visits (
  host TEXT NOT NULL,
  day TEXT NOT NULL,
  visitor TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (host, day, visitor)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS dashboard_limits (
  bucket TEXT PRIMARY KEY,
  until_ms INTEGER NOT NULL,
  hits INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS dashboard_limits_expiry ON dashboard_limits(until_ms);
CREATE INDEX IF NOT EXISTS dashboard_visitors ON dashboard_visits(host, visitor);
