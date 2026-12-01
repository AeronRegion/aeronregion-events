-- Nickname shown before the in-game name: "Nickname (in-game name)".
ALTER TABLE users ADD COLUMN nickname TEXT;
ALTER TABLE entries ADD COLUMN nick TEXT;
