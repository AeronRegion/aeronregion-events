# AR Events (events.aeronregion.net)

Aeron Region tournaments: sign-ups, letter/type draws, team submissions with legality checks, brackets (single, double, Swiss + top cut, round robin) and team sheets. Also replaces teamsheets.app (`/sheets/`: a two-player sheet exchange room and a quick printable sheet).

Separate from ARdex on purpose: ARdex stays a non-sponsored data tool; this site runs events.

## Stack
- Astro (server output) on a Cloudflare Worker, `@astrojs/cloudflare`
- Cloudflare D1 (SQLite) for accounts, events, entries, reports, logs; schema in `migrations/`
- Sign-in with Discord and/or Google (OAuth). Roles: player, host (creates/runs events), admin (runs everything, sets roles at /admin/users)
- Pokémon/item/move names from `@pkmn/dex` (`npm run data` builds `src/data/dex.json`; sprite ids come from ARdex's data if `../aeronregion-dex` sits next to this repo)

## One-time setup (Cloudflare + sign-in apps)
1. **Database**: `npx wrangler d1 create aeronregion-events`, paste the `database_id` into `wrangler.jsonc`, commit.
2. **Worker**: Cloudflare dashboard → Workers & Pages → Create → Import a repository → `AeronRegion/aeronregion-events`.
   Build command `npm run build`, deploy command `npm run deploy` (applies new migrations, then deploys).
   The custom domain `events.aeronregion.net` comes from `wrangler.jsonc` routes.
3. **Discord sign-in**: discord.com/developers/applications → New Application → OAuth2 → add redirect
   `https://events.aeronregion.net/auth/discord/callback`. Copy Client ID + Client Secret.
4. **Google sign-in** (optional): console.cloud.google.com → APIs & Services → Credentials → OAuth client ID (Web), redirect
   `https://events.aeronregion.net/auth/google/callback`; consent screen "External", scopes email/profile/openid.
5. **Secrets** (Worker → Settings → Variables and Secrets, type Secret): `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
6. **First admin**: put your Discord user id in `ADMIN_DISCORD_IDS` (and/or email in `ADMIN_EMAILS`) in `wrangler.jsonc`. Those accounts become admin on sign-in; give other people host/admin at /admin/users.
7. **teamsheets.app**: Cloudflare → teamsheets.app → Rules → Redirect Rules → all requests → `https://events.aeronregion.net/sheets/` (301), or let it lapse.

## Local development
```
npm install
echo DEV_LOGIN=1 > .dev.vars       # test sign-in at /login without Discord/Google (never set in production)
npm run build && npm run db:local
npm run preview                    # http://localhost:8787
npm run seed                       # optional: sample events (Alphabet Draw mid-registration, finished Draft Monotype Swiss)
npm test                           # bracket engine, draws, team checks
node scripts/shots.mjs http://localhost:8787 "" / /sheets/   # screenshots in .cache/shots (desktop/phone, light/dark)
```

## How an event runs
1. Host: **New event** → pick a preset (Alphabet Draw, Draft Monotype, plain VGC) → **Manage** to adjust rules, dates, rewards, rules PDF link, player-only note (room name/password).
2. **Open registration**. Players sign in, **Sign up**, spin the wheel (the server draws and saves it; no rerolls), paste their Showdown team. Teams are checked live against the rules and their draw; they can edit until the deadline.
3. At the deadline entries lock and sheets become visible as the event says (closed = Pokémon only, open = full sets, hidden).
4. **Start bracket** (optionally only players with a legal team). Seeding shuffles or follows sign-up order.
5. Players open their match, see both sheets, play, and both report the score. Matching reports apply automatically; disagreements wait for a host. Hosts can set, fix or clear any result (only while later matches are unplayed).
6. Swiss: host pairs each round, then starts the top cut. When the bracket is done, **Mark event finished**.

Draws and every score change are in the event's log (Manage page).
