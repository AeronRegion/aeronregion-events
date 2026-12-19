-- Draft League extras (Grant, 19 DEC 2026): saved templates anyone running a league can start from.
-- Applied by ensureLeagueExtras() in src/lib/server.ts on first request; kept here so fresh databases get it too.
CREATE TABLE IF NOT EXISTS league_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  config_json TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
