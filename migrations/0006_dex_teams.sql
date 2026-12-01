-- ARdex Teambuilder teams saved to an account (optional; ARdex works without signing in).
-- teams_json: the account's teams, each with an id and u (last change, ms). gone_json: deleted team ids [{id, t}]
-- so a delete on one device removes the team on the others.
CREATE TABLE dex_teams (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  teams_json TEXT NOT NULL DEFAULT '[]',
  gone_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
