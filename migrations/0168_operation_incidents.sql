CREATE TABLE IF NOT EXISTS operation_incidents (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL,
  account TEXT NOT NULL,
  last_seen INTEGER NOT NULL,
  detected INTEGER NOT NULL,
  assignee TEXT NOT NULL DEFAULT '',
  heartbeat INTEGER,
  receipt INTEGER,
  ended INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS operation_open_account
  ON operation_incidents(platform, account) WHERE ended IS NULL;

CREATE TABLE IF NOT EXISTS operation_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  incident TEXT NOT NULL REFERENCES operation_incidents(id),
  executor TEXT NOT NULL,
  method TEXT NOT NULL,
  note TEXT NOT NULL,
  recorded INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS operation_actions_incident ON operation_actions(incident, recorded);
