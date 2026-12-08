-- Event kinds: 'tournament' (everything so far) or 'draft-league'. A league keeps its template settings in league_json.
ALTER TABLE events ADD COLUMN kind TEXT NOT NULL DEFAULT 'tournament';
ALTER TABLE events ADD COLUMN league_json TEXT;
