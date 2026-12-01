-- Uploaded files (rules PDFs). Kept in D1: small files only (the page caps uploads at 1.5 MB).
CREATE TABLE files (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'rules',
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  size INTEGER NOT NULL,
  data BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX files_event ON files(event_id, kind);
