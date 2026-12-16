-- #939: retain timestamped observations and action context for within-account experiments.
CREATE TABLE IF NOT EXISTS x_post_observations (
  account_handle TEXT NOT NULL,
  post_id TEXT NOT NULL,
  observed_at INTEGER NOT NULL,
  replies INTEGER NOT NULL,
  likes INTEGER NOT NULL,
  PRIMARY KEY (account_handle, post_id, observed_at)
);
CREATE TABLE IF NOT EXISTS x_action_context (
  event_id TEXT PRIMARY KEY,
  account_handle TEXT NOT NULL,
  experiment_id TEXT NOT NULL DEFAULT '',
  variant TEXT NOT NULL DEFAULT '',
  market TEXT NOT NULL,
  source TEXT NOT NULL,
  prompt_hash TEXT NOT NULL,
  body_hash TEXT NOT NULL
);
