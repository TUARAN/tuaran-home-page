-- Single office Mac. One JSON map per 15 minutes, keyed by capture time.
CREATE TABLE IF NOT EXISTS mac_guard_history (
  bucket INTEGER PRIMARY KEY,
  samples TEXT NOT NULL
);
