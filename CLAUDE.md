# AR Events (events.aeronregion.net)

Tournament site for Aeron Region: sign-ups, draws (letters / types), team submissions, brackets, team sheets.
Replaces teamsheets.app (/sheets/). Kept separate from ARdex (ARdex = non-sponsored data tool). See README for setup.

## Stack
- Astro server output on Cloudflare Workers (@astrojs/cloudflare), D1 database `DB` (migrations/), Discord + Google OAuth.
- Pure logic with unit tests: src/lib/bracket.ts, draw.ts, team.ts, rules.ts (`npm test`). Pages call them; keep logic out of pages.
- Styles: src/styles/global.css + tokens.css are copied from ARdex (same look); our own components are in events.css.
  ARdex's global CSS repaints links with !important, so anchors styled as buttons/cards need `html body main a.x` overrides (bottom of events.css).

## Working rules (READ FIRST)
- git pull before any change. Edit files; never rewrite a whole file from scratch.
- Schema changes: add a NEW numbered file in migrations/ (never edit an applied one). `npm run deploy` applies them.
- After a change: `npm test`, `npm run build`, run it locally (`npm run preview` + `npm run seed`) and look at screenshots
  (`node scripts/shots.mjs`, desktop + phone, light + dark). Phone pages must not scroll sideways (the script fails if they do).
- Add a line to docs/changelog.md; design decisions go in docs/decisions.md.
- Every clickable box shows hover, press and keyboard focus (.btn). Dark mode hovers are a faint lift, never a light color.
- Dates: "07 NOV 2026"; times show in the viewer's own time zone (<When>). Percentages two decimals.
- Never trust the browser: draws happen in /api/draw on the server and are saved before the wheel spins.
- DEV_LOGIN must never be set in production.

## Locked decisions
- Accounts: Discord and Google sign-in, one account can link both. Roles player / host / admin; ADMIN_DISCORD_IDS / ADMIN_EMAILS bootstrap admins.
- Hosts: an event's creator, its co-hosts and every admin run it.
- Alphabet Draw preset follows AR_ALPHABET_DRAW_V1.0: draw 2 letters, not unique, X and Y removed, drawing U+Q together lets the player redraw one (or keep both), Iron Paradoxes use their second word, 2 restricted slots, ban list from the rules PDF.
- Draft Monotype preset: draw 2 types, keep 1, unique (a kept type is gone for others).
- Ban list syntax: "Kyogre" bans every form; "=Landorus" bans only that exact form.
- Score reports: both players report; matching reports apply, mismatches wait for a host. Hosts can set/fix/clear results while later matches are unplayed.
- Sheets: closed (Pokémon only) / open (full sets) / hidden, shown once registration closes. Owners and hosts always see full teams.
- Sprites: PokéAPI HOME artwork, box icons, SV type icons (same as ARdex). Pokémon names link to ARdex.
