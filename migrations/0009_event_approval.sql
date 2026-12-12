-- Event approval (Grant, 12 DEC 2026): events made by hosts wait for an admin or moderator before sign-ups open.
-- Applied by ensureLeagueColumns() in src/lib/server.ts on first request; kept here so fresh databases get it too.
ALTER TABLE events ADD COLUMN approval TEXT;
UPDATE events SET approval = 'approved' WHERE status != 'draft';
