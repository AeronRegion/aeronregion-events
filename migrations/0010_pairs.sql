-- Multi Battle pairs (Grant, 14 DEC 2026): a signed-up player invites another (a -> b, entry ids); accepted pairs play the bracket together.
-- Applied by ensurePairsTable() in src/lib/server.ts on first request; kept here so fresh databases get it too.
CREATE TABLE IF NOT EXISTS pairs (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  a TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  b TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS pairs_event ON pairs(event_id);
