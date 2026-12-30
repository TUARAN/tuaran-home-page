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

-- One versioned snapshot per accepted inbound event, with no message body or subscriber identity.
CREATE TABLE IF NOT EXISTS mango_audit (
  id TEXT PRIMARY KEY,
  created INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  state TEXT NOT NULL,
  route TEXT NOT NULL,
  kind TEXT NOT NULL,
  accepted_ms INTEGER,
  delivered_ms INTEGER,
  data TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS mango_audit_time ON mango_audit(created DESC, id DESC);
CREATE INDEX IF NOT EXISTS mango_audit_state ON mango_audit(state, created DESC);

CREATE INDEX IF NOT EXISTS mango_actor ON mango_audit(json_extract(data,'$.user.actor'),created);
CREATE INDEX IF NOT EXISTS mango_lookup ON mango_audit(json_extract(data,'$.user.lookup'),created);

-- Only counts, field labels, row references and short content fingerprints.
CREATE TABLE IF NOT EXISTS mango_doc_checks (
  started INTEGER PRIMARY KEY,
  report TEXT NOT NULL
);

-- Shared human labels, independent of signed delivery updates. No message content.
CREATE TABLE IF NOT EXISTS mango_review (
  message_id TEXT PRIMARY KEY REFERENCES mango_audit(id) ON DELETE CASCADE,
  effective INTEGER CHECK(effective IN(0,1)),
  followup INTEGER CHECK(followup IN(0,1)),
  avoidable INTEGER CHECK(avoidable IN(0,1)),
  wasted INTEGER CHECK(wasted IN(0,1))
) WITHOUT ROWID;

-- One schedule shared by all dashboard sessions and the signed collector.
CREATE TABLE IF NOT EXISTS doc_schedule (
  id INTEGER PRIMARY KEY CHECK(id=1),
  requested INTEGER,
  started INTEGER,
  due INTEGER NOT NULL,
  heartbeat INTEGER,
  phase TEXT NOT NULL DEFAULT 'idle',
  trigger TEXT
);

CREATE TABLE IF NOT EXISTS doc_approvals (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  started INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  state TEXT NOT NULL,
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS doc_approval_state ON doc_approvals(state,started);
