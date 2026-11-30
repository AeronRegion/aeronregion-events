-- Accounts: sign in with Discord and/or Google. role: player | host (creates and runs events) | admin (also manages roles)
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  avatar TEXT,
  discord_id TEXT UNIQUE,
  google_id TEXT UNIQUE,
  email TEXT,
  ign TEXT,                      -- in-game / Showdown name shown in brackets
  role TEXT NOT NULL DEFAULT 'player',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

-- status: draft (hosts only) | open (registration) | closed (registration over, waiting to start) | live (bracket running) | done
CREATE TABLE events (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  rewards TEXT NOT NULL DEFAULT '',
  rules_url TEXT NOT NULL DEFAULT '',
  private_note TEXT NOT NULL DEFAULT '',   -- only signed-up players and hosts see it (room name, password…)
  rules_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  starts_at TEXT,                -- ISO UTC
  reg_closes_at TEXT,            -- ISO UTC; teams lock at this time
  bracket_json TEXT,
  bracket_version INTEGER NOT NULL DEFAULT 0,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE event_hosts (
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (event_id, user_id)
);

CREATE TABLE entries (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id),
  ign TEXT NOT NULL,
  draw_json TEXT,
  team_text TEXT,
  team_json TEXT,
  team_errors TEXT,             -- JSON list; empty list = legal
  submitted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (event_id, user_id)
);

-- Score reports from players; applied when both agree (or a host confirms)
CREATE TABLE reports (
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  match_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  sa INTEGER NOT NULL,
  sb INTEGER NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (event_id, match_id, user_id)
);

-- Who did what (draws, score changes, host actions)
CREATE TABLE log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT,
  user_id TEXT,
  action TEXT NOT NULL,
  detail TEXT,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX log_event ON log(event_id, id);

-- Team sheet exchange rooms (what teamsheets.app did): two players post their six, both shown once both are in
CREATE TABLE exchanges (
  code TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'closed',   -- closed: names only, open: full sets
  a_name TEXT, a_team TEXT, a_key TEXT,
  b_name TEXT, b_team TEXT, b_key TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
