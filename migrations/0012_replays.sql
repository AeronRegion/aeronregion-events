-- Battle replays from the server mod (Grant, 19 DEC 2026: record every battle, keep forever).
-- Applied by ensureReplayTables() in src/lib/replaystore.ts on first use; kept here so fresh databases get it too.
-- The full battle (teams + log) is gzipped JSON: in R2 (binding REPLAYS) when bound, else base64 in replays.data.
CREATE TABLE IF NOT EXISTS replays (
  id TEXT PRIMARY KEY,
  format TEXT NOT NULL,
  started_at TEXT,
  ended_at TEXT,
  players TEXT NOT NULL,
  winner TEXT,
  result TEXT NOT NULL DEFAULT '',
  store TEXT NOT NULL,
  data TEXT,
  bytes INTEGER NOT NULL DEFAULT 0,
  event_slug TEXT,
  match_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS replay_players (
  replay_id TEXT NOT NULL REFERENCES replays(id) ON DELETE CASCADE,
  name_key TEXT NOT NULL,
  ended_at TEXT,
  PRIMARY KEY (replay_id, name_key)
);
CREATE INDEX IF NOT EXISTS replay_players_name ON replay_players(name_key, ended_at);
CREATE INDEX IF NOT EXISTS replays_event ON replays(event_slug, ended_at);
