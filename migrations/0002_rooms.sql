-- Team sheet rooms, modeled on teamsheets.app: one lobby per tournament, challenge -> 10 s countdown ->
-- both sheets revealed for a few minutes (pick your four) -> battle -> back to lobby. Chat and admins.
CREATE TABLE rooms (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,           -- link: /sheets/<slug>; event rooms are "e-<event slug>"
  name TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'closed', -- closed: names only at reveal; open: full sets (all fields required)
  reveal_seconds INTEGER NOT NULL DEFAULT 180,
  password_hash TEXT,                  -- null for event rooms (entry is by sign-up instead)
  access_key TEXT NOT NULL,            -- cookie value given after the right password
  admin_code_hash TEXT NOT NULL,
  event_id TEXT REFERENCES events(id) ON DELETE CASCADE,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE room_players (
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  name TEXT NOT NULL,                  -- in-game name, unique per room (case-insensitive)
  name_lc TEXT NOT NULL,
  user_id TEXT,                        -- set when signed in
  token_hash TEXT NOT NULL,            -- this browser's player cookie
  team_json TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  muted INTEGER NOT NULL DEFAULT 0,
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen INTEGER NOT NULL DEFAULT 0, -- ms
  PRIMARY KEY (room_id, name_lc)
);
CREATE TABLE room_bans (
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  name_lc TEXT NOT NULL,
  name TEXT NOT NULL,
  PRIMARY KEY (room_id, name_lc)
);
-- status: pending (challenge sent) | declined | cancelled | live (accepted; countdown/reveal/battle by time) | done
CREATE TABLE room_matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  a TEXT NOT NULL,                     -- challenger name_lc
  b TEXT NOT NULL,                     -- challenged name_lc
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  reveal_at INTEGER,                   -- ms: countdown ends, sheets show
  reveal_until INTEGER,                -- ms: reveal ends (or both ready)
  a_ready INTEGER NOT NULL DEFAULT 0, b_ready INTEGER NOT NULL DEFAULT 0,
  a_done INTEGER NOT NULL DEFAULT 0, b_done INTEGER NOT NULL DEFAULT 0,
  revealed_note INTEGER NOT NULL DEFAULT 0 -- "reveal has ended" chat line written
);
CREATE INDEX room_matches_room ON room_matches(room_id, status);
CREATE TABLE room_chat (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  name TEXT,                           -- null for system lines
  text TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX room_chat_room ON room_chat(room_id, id);
