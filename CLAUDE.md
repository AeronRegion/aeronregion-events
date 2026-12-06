# AR Events (events.aeronregion.net)

Tournament site for Aeron Region: sign-ups, draws (letters / types), team submissions, brackets, team sheets.
Replaces teamsheets.app (/sheets/ rooms work like it: see aeron-server-notes/design-references.md). Kept separate from ARdex (ARdex = non-sponsored data tool). See README for setup.

## Stack
- Astro server output on Cloudflare Workers (@astrojs/cloudflare), D1 database `DB` (migrations/), Discord + Google OAuth.
- Pure logic with unit tests: src/lib/bracket.ts, draw.ts, team.ts, rules.ts (`npm test`). Pages call them; keep logic out of pages.
- Styles: src/styles/global.css + tokens.css are copied from aeronregion-site (the main site, NOT ARdex); our components are in events.css.
  Before building UI modeled on another site, read aeron-server-notes/design-references.md and study the reference in a browser first.

## Working rules (READ FIRST)
- REUSE ARDEX FIRST (Grant, 30 NOV 2026: "utilize what we've already built in ardex"): before building any picker, list, search box, icon, type label or Pokémon/move/item display, look at how aeronregion-dex does it and port that (e.g. src/scripts/ac.ts = ARdex's src/lib/ac.ts autocomplete; box icons with sprite fallback; SV type icons). Never use the browser's <datalist> popup.
- git pull before any change. Edit files; never rewrite a whole file from scratch.
- Schema changes: add a NEW numbered file in migrations/ (never edit an applied one). `npm run deploy` applies them.
- Phone checks use Grant's iPhone: 402x874 CSS px (his screenshots are 804x1748 at 2x; Grant, 01 DEC 2026). Test phone interactions too (tap into boxes, open lists), not just page width: a list hidden only on phones passed the width check.
- After a change: `npm test`, `npm run build`, run it locally (`npm run preview` + `npm run seed`) and look at screenshots
  (`node scripts/shots.mjs`, desktop + phone, light + dark). Phone pages must not scroll sideways (the script fails if they do).
- Add a line to docs/changelog.md; design decisions go in docs/decisions.md.
- Every clickable box shows hover, press and keyboard focus (.btn = the main site's bevelled block button).
- Dates: "07 NOV 2026"; times show in the viewer's own time zone (<When>). Percentages two decimals.
- Never trust the browser: draws happen in /api/draw on the server and are saved before the case strip scrolls.
- DEV_LOGIN must never be set in production.
- Local preview: wrangler dev reads .dev.vars next to dist/server/wrangler.json, so `cp .dev.vars dist/server/` after each build (else /auth/dev is a 404 and the seed silently does nothing). Draws need action=reveal per strip before pick.
- Security (site test 01 DEC 2026): user-entered links go through safeUrl (lib/page.ts); JSON inside <script> via set:html must escape "<"; server-side length caps, not just maxlength. Test with fetch POSTs that skip the browser.

## Locked decisions
- Top bar size is shared with aeronregion.net and ARdex (Grant, 05 DEC 2026): 56px bar + 3px rule, 1280px wide, logo 23.2px, tabs 16.32px, outlined buttons 14.72px. Keep the header matching the main site's. Buttons: dark mode, Aeron Region | ARdex | Events (fixed widths, current site filled), then the account in a 132px right slot (same spots as the other two sites).
- Accounts: Google (listed first) and Discord sign-in with their logos, one account can link both. Name shows as "Nickname (in-game name)" with the in-game name in italics (components/Who.astro); brackets and sheet rooms use the in-game name. Player icons are Minecraft heads from the in-game name (components/Avatar.astro, fmt.ts mcHead via mc-heads.net), Discord/Google picture as fallback. Roles player / host / admin; ADMIN_DISCORD_IDS / ADMIN_EMAILS bootstrap admins.
- Who runs an event: its creator, hosts added to it, every admin and every moderator.
- Alphabet Draw preset follows AR_ALPHABET_DRAW_V1.0: draw 2 letters, not unique, X and Y removed, Q and U are never drawn together (draw.neverPair; Grant clarified 30 NOV 2026), Iron Paradoxes use their second word, 2 restricted slots, ban list from the rules PDF.
- Draft Monotype preset: draw 2 types, keep 1, unique (a kept type is gone for others).
- Ban list syntax: "Kyogre" bans every form; "=Landorus" bans only that exact form.
- Scores: hosts enter every result (Grant, 30 NOV 2026); players don't report. Entry is Challonge-style on the Bracket tab: hover a match -> orange pencil -> "Report scores" dialog with "Verify the winner" (BracketView host prop; posts to /e/<slug>/m/<id> with x-autosave). The Bracket tab is where the bracket is managed, apart from Battle. Hosts can set/fix/clear results while later matches are unplayed.
- Sheets: closed (Pokémon only) / open (full sets) / hidden, shown once registration closes. Owners and hosts always see full teams.
- Look follows aeronregion.net (Grant, 30 NOV 2026): petal/maroon palette, fonts like ARdex (Grant, 30 NOV 2026): Segoe UI text at regular/semibold weights, h1/h2 headings Rubik 700, logo Rubik 800, bevelled block buttons, square panels, 2px ink rules, maroon side panels, the main site's header and footer. Not ARdex's blue utility look.
- Draw animation: CS:GO-style case strip (tiles scroll under a center marker, tick sound, rarity bar, winning tile glows; letter rarity = how many usable Pokémon start with it: gold most > red > pink > purple > blue), one strip per drawn item, one click per strip (Grant: click twice for the suspense; the server saves the whole draw on the first click and records each reveal in draw.revealed, so a refresh never shows unopened letters). Not a wheel. Sound toggle remembered per browser.
- Bracket: Challonge-style SVG (design-references.md): rounds header bar, 200x45 matches with seed | name | score, pink winner score, elbow connectors, byes not drawn, hover highlights a player everywhere, match numbers in play order, "Winner of N" / "Loser of N" placeholders. Double elimination: winners bracket (+ grand final, reset) above the losers bracket. Swiss: standings with W/L history chips and shared ranks, round tables, top cut as a bracket.
- Team sheets: VGC broadcast style (Worlds stream overlay, Grant 30 NOV 2026): pink card per Pokémon, pale yellow name bar with type badges + Tera hexagon, white ability pill, dark pink item pill with the item icon in a white circle, four dark pink move tabs with type badges, artwork right. Closed sheets: name bar + artwork only. Cards ~290px+ wide (sheets stack, never squeezed side by side).
- Sheet rooms = teamsheets.app flow (Grant, 30 NOV 2026): one room per event, inside the event, join with your six, lobby with Challenge buttons, accept -> 5 s countdown -> both sheets for 15 min (event rooms) to pick four, "Close, back to lobby" (both) ends it early; sheets always come from each player's current submitted team -> "in battle" until End battle; chat with system lines; creator/hosts are admin, admin code makes mods admin (kick, ban, mute, view team). Lobby polls /api/room/<slug> every 2 s (lib/rooms.ts, lib/roomflow.ts, scripts/lobby.ts). Don't name classes .reveal (main site's scroll-in animation hides them).
- Manage page (Grant, 30 NOV 2026): Next step box, Event info, Format (battle style Singles/Doubles/Triples/VGC + team format 6v6/3v3/Bring 6 pick 4 make the format label; bracket settings shown per type with a plain explanation; BO1/BO3/BO5), Ban list (ARdex-style pickers with icons for Pokémon, moves, abilities, items), players; autosaves. Event page shows only format, restrictions, bans (Pokémon as icons) and team sheets: the About text covers the rest.
- Form names always follow ARdex's formLabel (lib/dex.ts formLabel/exactLabel): "Landorus (Therian)", "Landorus (Incarnate)" for an exact base-form ban. Never invent wording like "(this form)".
- Restricted slots: a number per team + which groups count (Legendaries, Mythicals, Paradoxes, Ultra Beasts) + an "Also restricted" list; the shown restricted list leaves out banned Pokémon. OHKO moves are one checkbox. "Players must fill in": item / ability / moves / Tera checkboxes; EVs and natures are never asked for.
- Entry page team input: a builder like the ARdex Teambuilder (focus a box -> list under the card: Pokémon you can use with icon/types/abilities/stats (Name, stat and BST headings sort like ARdex: stats highest first, again flips, third click resets; Grant 01 DEC 2026), abilities with descriptions, Tera types with hexagons, learnable moves with types; shiny toggle; public/teamdata.json from scripts/teamdata.mjs) with a "Paste Showdown text or PokéPaste" tab.
- ARdex sign-in (Grant, 01 DEC 2026): ARdex uses these same accounts, optionally, to save Teambuilder teams (/api/dex/teams, lib/teamsync.ts). `next` may point back to https://dex.aeronregion.net or https://aeronregion.net (safeNext); keep CORS limited to those two origins (the main site got the same Sign in menu, Grant 05 DEC 2026). Accounts must stay optional on ARdex.
- Roles: player / host / moderator (host + can switch people between player and host) / admin. Admin menu: New event, My events, Members.
- Dates: a date box + a typed time tidied to "7:30 PM" (Base.astro); sign-ups close is listed before the event start. Letter draws: per-Pokémon letter overrides as chips (draw.letterOverrides) with an "Iron Paradoxes (second word)" add-all button; ironSurname is only read for old events. Overview shows a big countdown (sign-ups close, then start).
- Draws: letters, types or Pokédex colors (scripts/data/colors.json from PokeAPI).
- No match pages (Grant, 30 NOV 2026): matches in the bracket aren't links; for hosts a click opens the score dialog. /e/<slug>/m/<id> only takes the dialog's POST (GET redirects to the bracket). Sheets appear only in Battle.
- Players tab never shows other players' teams (bring 6 pick 4); bracket and Swiss tables show each player's draw next to their name.
- Event tabs (Grant, 30 NOV 2026): Info, Players, (Bracket once started), Battle (the sheet room), Team Submission, Manage.
- Sheet rooms for events live inside the event (/e/<slug>/room tab, entrants and hosts join automatically). The Team sheets menu page is only "Make a sheet" (no room list or room creation). Header menu for hosts is "Admin".
- Team input: Showdown text, a name list, or a PokéPaste link (pokepast.es/<id>; the Worker fetches /<id>/json and saves the text, so later edits to the paste don't change a locked team).
- Pokémon list (src/data/dex.json) = ARdex's species.json names exactly (scripts/dex.mjs filters to them when ARdex sits next to this repo); form art ids corrected from PokeAPI pokemon.csv (scripts/data/pokeapi-ids.json) where ARdex reuses the base id.
- Letter pool editor: one row of 26 letter buttons, click toggles active (white) / inactive (red); "Never drawn together" input ("QU"): once one is drawn the other can't be (draw.neverPair) (Grant, 30 NOV 2026).
- Sprites: PokéAPI HOME artwork, box icons, SV type icons (same as ARdex). Pokémon names link to ARdex.
