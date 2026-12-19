-- Draft League week battles (Grant, 19 DEC 2026): one row per reported scheduled battle. The schedule itself is computed
-- (league.ts buildSchedule), so a row is keyed by week + the two team ids; hosts enter the games each side won.
-- Applied by ensureLeagueExtras() in src/lib/server.ts too.
CREATE TABLE IF NOT EXISTS league_matches (
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  week INTEGER NOT NULL,
  a TEXT NOT NULL,
  b TEXT NOT NULL,
  wa INTEGER NOT NULL,
  wb INTEGER NOT NULL,
  by_user TEXT,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (event_id, week, a, b)
);
