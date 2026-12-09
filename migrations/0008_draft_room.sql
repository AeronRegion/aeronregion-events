-- Draft League phase 2: one row per league holding the whole draft (teams, board, picks, suggestions, clock) as JSON.
-- Additive only. `version` guards against two admins saving at the same moment.
CREATE TABLE IF NOT EXISTS league_drafts (
  event_id TEXT PRIMARY KEY,
  state_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
