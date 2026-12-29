// Public list of AR events for the ARdex Teambuilder's Format picker (Grant, 06 DEC 2026: "allow for regulation AND events
// to sort in ardex teambuilder"): every non-draft event, newest first, with the Pokémon its rules allow (ARdex names).
import type { APIRoute } from 'astro';
import { db, E } from '../../../lib/server';
import { DEX_ORIGIN } from '../../../lib/teamsync';
import { normalizeRules, colorFits, mustBeShiny, OHKO_MOVES } from '../../../lib/rules';
import { mons, findMon, letterOf, MEGA_STONES } from '../../../lib/dex';
import { fullyRevealed } from '../../../lib/draw';
import { usable, hostBans, bannedByEvent } from '../../../lib/team';
import { tmFormats } from '../../../lib/tourneymon';
import { waitUntil } from 'cloudflare:workers';
import type { TeamRules } from '../../../lib/rules';

// Which ARdex Teambuilder format's tier list an event sorts by (Grant, 07 DEC 2026: a Doubles UU event must not show Singles tiers like Uber); null = no tier list
const TIER_FORMAT: Record<string, string> = {
  'sm-anythinggoes': 'sv-ag', 'sm-ubers': 'sv-ubers', 'sm-ou': 'sv-ou', 'sm-monotype': 'sv-mono', 'sm-uu': 'sv-uu', 'sm-ru': 'sv-ru', 'sm-nu': 'sv-nu', 'sm-pu': 'sv-pu', 'sm-zu': 'sv-zu', 'sm-lc': 'sv-lc',
  'sm-doublesubers': 'dbl-ubers', 'sm-doublesou': 'dbl-ou', 'sm-doublesuu': 'dbl-uu', 'sm-doubleslc': 'dbl-lc',
  'nd-ou': 'nd-ou', 'nd-uu': 'nd-uu', 'nd-ru': 'nd-ru',
};

// Short regulation name for "Not in …" labels on refused rows
const NOT_IN: Record<string, string> = {
  'sm-anythinggoes': 'AG', 'sm-ubers': 'Ubers', 'sm-ou': 'OU', 'sm-monotype': 'Monotype', 'sm-uu': 'UU', 'sm-ru': 'RU', 'sm-nu': 'NU', 'sm-pu': 'PU', 'sm-zu': 'ZU', 'sm-lc': 'LC',
  'sm-doublesubers': 'DUbers', 'sm-doublesou': 'DOU', 'sm-doublesuu': 'DUU', 'sm-doubleslc': 'DLC',
  'nd-ou': 'ND OU', 'nd-uu': 'ND UU', 'nd-ru': 'ND RU', 'nd-doubles': 'ND Doubles',
};

// Banned items, moves and abilities for the ARdex Teambuilder's pick lists (Grant, 17 DEC 2026: "update the teambuilder to reflect all of these")
import dexData from '../../../data/dex.json';
const STONE_IDS = ((dexData as any).megaStones as string[]).map((n) => n.toLowerCase().replace(/[^a-z0-9]/g, ''));
/** Every Mega Stone banned (e.g. tourneymon National Dex RU): Mega forms are listed as banned too, so ARdex doesn't offer them. */
const megasOff = (t: { banItems: string[] }) => { const b = new Set(t.banItems.map((n) => n.toLowerCase().replace(/[^a-z0-9]/g, ''))); return STONE_IDS.every((x) => b.has(x)); };
const dropMegas = (t: { banItems: string[] }, legal: string[], banned: string[]) => {
  if (!megasOff(t)) return;
  for (let i = legal.length - 1; i >= 0; i--) if (/-Mega/.test(legal[i]) && !/^Rayquaza/.test(legal[i])) banned.push(...legal.splice(i, 1));
};
const itemMoveBans = (t: { banItems: string[]; banMoves: string[]; banAbilities: string[]; banOHKO?: boolean; gimmicks?: { mega: boolean | null } }) =>
  ({ banItems: [...new Set([...t.banItems, ...(t.gimmicks?.mega === false ? MEGA_STONES : [])])], banMoves: [...new Set([...t.banMoves, ...(t.banOHKO ? OHKO_MOVES : [])])], banAbilities: [...new Set(t.banAbilities)] });

// Speed (Grant, 29 DEC 2026: "why is teambuilder being slow"): this took 0.4 to 1.5 s on every Teambuilder visit.
/** Allowed and banned Pokémon for a rule set, worked out once per Worker copy (1,257 Pokémon x every event otherwise). */
const listCache = new Map<string, { legal: string[]; banned: string[] }>();
// Saved for new Worker copies too, under this build's number, so a rule change in the code never reads old lists. Holds rule sets only, nothing about players.
const LIST_KEY = `https://events.aeronregion.net/__cache/lists-${__BUILD__}`;
let loaded = false, unsaved = false;
const loadLists = async () => {
  if (loaded) return; loaded = true;
  try { const hit = await (caches as any).default.match(LIST_KEY); if (hit) for (const [k, v] of await hit.json() as any) if (!listCache.has(k)) listCache.set(k, v); } catch {}
};
const saveLists = () => {
  if (!unsaved) return; unsaved = false;
  waitUntil((caches as any).default.put(LIST_KEY, new Response(JSON.stringify([...listCache]), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=86400' } })).catch(() => {}));
};
const lists = (t: TeamRules) => {
  const key = JSON.stringify(t); let v = listCache.get(key);
  if (!v) {
    const hb = hostBans(t), legal: string[] = [], banned: string[] = [];
    for (const m of mons) { if (usable(m, t)) legal.push(m.n); else if (bannedByEvent(m, t, hb)) banned.push(m.n); }
    dropMegas(t, legal, banned);
    if (listCache.size > 200) listCache.clear();
    listCache.set(key, v = { legal, banned }); unsaved = true;
  }
  return v;
};
/** tourneymon's formats: their site answers slowly, so the last saved copy is sent right away and refreshed behind it when it's over 10 minutes old. */
const TM_KEY = 'https://events.aeronregion.net/__cache/tm-formats-v1', TM_FRESH = 600_000;
const buildTm = async () => {
  const out = (await tmFormats()).map((f) => ({ mine: undefined, ...itemMoveBans(f.rules.team), slug: f.slug, name: f.name, done: false, private: false, tier: TIER_FORMAT[f.reg ?? ''] ?? null, notIn: NOT_IN[f.reg ?? ''] ?? null, ...lists(f.rules.team) }));
  await (caches as any).default.put(TM_KEY, new Response(JSON.stringify({ at: Date.now(), out }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=86400' } }));
  return out;
};
const tmList = async () => {
  try {
    const hit = await (caches as any).default.match(TM_KEY);
    if (hit) { const { at, out } = await hit.json() as any; if (Date.now() - at > TM_FRESH) waitUntil(buildTm().catch(() => {})); return out as Awaited<ReturnType<typeof buildTm>>; }
    return await buildTm();
  } catch { return []; }
};

const origin = (o: string | null) => (o === DEX_ORIGIN || (E.DEV_LOGIN === '1' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(o ?? '')) ? o! : DEX_ORIGIN);

// Private formats (Grant, 14 DEC 2026: "possibly a private format so I can build something through ardex"): a draft event shows up
// only for the people who run it (creator, its hosts, admins, moderators) when ARdex sends the sign-in cookie.
export const GET: APIRoute = async ({ request, locals }) => {
  const u = locals.user, staff = u?.role === 'admin' || u?.role === 'moderator';
  const lead = loadLists(), tm = lead.then(tmList); // fetched while the database answers
  const rows = (await db().prepare(`SELECT slug, name, status, starts_at, rules_json FROM events WHERE (status NOT IN ('draft', 'cancelled') OR (status = 'draft' AND (?1 OR created_by = ?2 OR EXISTS (SELECT 1 FROM event_hosts h WHERE h.event_id = events.id AND h.user_id = ?2)))) ORDER BY status = 'draft' DESC, status = 'done', COALESCE(starts_at, created_at) DESC LIMIT 50`).bind(staff ? 1 : 0, u?.id ?? '').all<any>()).results;
  // The signed-in player's own draws (Grant, 15 DEC 2026: "my account should communicate what I'm able to use"): ARdex limits
  // the Teambuilder list to what their draw allows and marks the ones that must be shiny.
  const myDraws = new Map<string, any>();
  if (u) for (const d of (await db().prepare("SELECT v.slug, e.draw_json FROM entries e JOIN events v ON v.id = e.event_id WHERE e.user_id = ? AND e.draw_json IS NOT NULL").bind(u.id).all<{ slug: string; draw_json: string }>()).results) {
    try { const st = JSON.parse(d.draw_json); if (st?.stage === 'done' && fullyRevealed(st) && st.kept?.length) myDraws.set(d.slug, st); } catch {}
  }
  await lead;
  const events = rows.map((r) => {
    const rules = normalizeRules(JSON.parse(r.rules_json)), t = rules.team;
    // banned: refused by the event itself (host bans, Mega Latios, Palafin...): ARdex labels them "Banned"; every other refused Pokémon is outside the regulation ("Not in <notIn>") (Grant, 08 DEC 2026)
    const { legal, banned } = lists(t);
    let mine: { kind: string; kept: string[]; legal: string[]; shiny: string[] } | undefined;
    const st = myDraws.get(r.slug), d = rules.draw;
    if (st && d.kind !== 'none') {
      const kept: string[] = st.kept;
      // Megas, Gmax and battle forms count by their base Pokémon (players enter base + stone)
      const baseOf = (m: (typeof mons)[number]) => (/-(Mega|Gmax|Primal)/.test(m.n) ? findMon(m.b) ?? m : m);
      const fits = (m: (typeof mons)[number]) => { const b = baseOf(m); return d.kind === 'letters' ? kept.includes(letterOf(b, d.ironSurname, d.letterOverrides)) : d.kind === 'types' ? kept.some((ty) => b.t.includes(ty)) : colorFits(b, d, kept); };
      const ml = legal.filter((n) => { const m = findMon(n); return !!m && fits(m); });
      mine = { kind: d.kind, kept, legal: ml, shiny: d.kind === 'colors' ? ml.filter((n) => mustBeShiny(baseOf(findMon(n)!), d, kept)) : [] };
    }
    return { mine, ...itemMoveBans(t), slug: r.slug, name: r.status === 'draft' ? `${r.name} (private draft)` : r.name, done: r.status === 'done', private: r.status === 'draft', tier: TIER_FORMAT[t.reg ?? ''] ?? null, notIn: NOT_IN[t.reg ?? ''] ?? null, legal, banned };
  });
  // Running tourneymon tournaments as formats (Grant, 17 DEC 2026: "I just want the reg to build in ardex")
  events.push(...await tm);
  saveLists();
  return new Response(JSON.stringify({ events }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': u ? 'private, no-store' : 'public, max-age=300', 'Access-Control-Allow-Origin': origin(request.headers.get('Origin')), 'Access-Control-Allow-Credentials': 'true', Vary: 'Origin, Cookie' } });
};
