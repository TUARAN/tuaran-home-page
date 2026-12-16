CREATE TABLE IF NOT EXISTS business_ledger (
  id TEXT PRIMARY KEY,
  business TEXT NOT NULL,
  reference TEXT NOT NULL,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL,
  delivery TEXT NOT NULL,
  revenue INTEGER NOT NULL CHECK(revenue >= 0),
  cost INTEGER NOT NULL CHECK(cost >= 0),
  hours INTEGER NOT NULL CHECK(hours >= 0),
  notes TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL,
  UNIQUE(business, reference)
);
CREATE INDEX IF NOT EXISTS business_ledger_date ON business_ledger(date);
