-- Draws are remembered per event even after a player leaves, so leaving and signing up again can't reroll.
-- key: "u:<user id>" or "n:<in-game name, lowercase>" (catches a second account with the same in-game name).
CREATE TABLE draw_memory (
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  draw_json TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (event_id, key)
);
