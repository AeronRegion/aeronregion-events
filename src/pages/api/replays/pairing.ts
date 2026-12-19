// Asked by the server mod before a battle: GET /api/replays/pairing?a=<minecraft uuid>&b=<minecraft uuid>
// -> {public:true, event, match} when the two are each other's current unplayed opponent in a running event bracket,
// else {public:false}. No sign-in; it reveals nothing else. UUIDs are turned into names through Mojang (cached a day),
// because event entries store in-game names. Plain names are accepted too.
import type { APIRoute } from 'astro';
import { db, E, type EventRow } from '../../../lib/server';
import { uuidHex, openMatchBetween, RateLimit } from '../../../lib/replay';
import { normalizeRules, isMulti } from '../../../lib/rules';
import { competitorOf } from '../../../lib/pairs';
import { getPairs } from '../../../lib/server';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const NO = { public: false };
const limit = new RateLimit(60, 60_000); // per IP, per Worker instance: plenty for the mod, stops hammering Mojang through us

async function nameOf(v: string): Promise<string | null> {
  const hex = uuidHex(v);
  if (!hex) return /^[A-Za-z0-9_]{2,16}$/.test(v.trim()) ? v.trim().toLowerCase() : null;
  const url = `https://sessionserver.mojang.com/session/minecraft/profile/${hex}`;
  const cache = (globalThis as any).caches?.default as Cache | undefined;
  let res = cache ? await cache.match(url) : undefined;
  if (!res) {
    try { res = await fetch(url, { headers: { Accept: 'application/json' } }); } catch { return null; }
    // found names are kept a day; unknown UUIDs and Mojang errors 5 minutes, so a bad UUID can't make us ask Mojang every time
    const ok = res.ok && res.status === 200;
    const body = ok ? await res.text() : '{}';
    if (cache) await cache.put(url, new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${ok ? 86400 : 300}` } })).catch(() => {});
    res = new Response(body);
  }
  try { const n = (await res.json() as { name?: string }).name; return n ? n.toLowerCase() : null; } catch { return null; }
}

export const GET: APIRoute = async ({ url, request }) => {
  if (!E.REPLAY_UPLOAD_TOKEN) return json({ error: 'Replay uploads are not set up yet' }, 503);
  if (!limit.take(request.headers.get('CF-Connecting-IP') ?? 'local')) return json({ error: 'Too many requests' }, 429);
  const [a, b] = await Promise.all([nameOf(url.searchParams.get('a') ?? ''), nameOf(url.searchParams.get('b') ?? '')]);
  if (!a || !b || a === b) return json(NO);
  const events = (await db().prepare("SELECT e.* FROM events e WHERE e.status = 'live' AND e.bracket_json IS NOT NULL AND EXISTS (SELECT 1 FROM entries x WHERE x.event_id = e.id AND lower(x.ign) = ?) AND EXISTS (SELECT 1 FROM entries y WHERE y.event_id = e.id AND lower(y.ign) = ?)").bind(a, b).all<EventRow>()).results;
  for (const ev of events) {
    try {
      const rules = normalizeRules(JSON.parse(ev.rules_json));
      const entries = (await db().prepare('SELECT id, lower(ign) AS ign FROM entries WHERE event_id = ? AND lower(ign) IN (?, ?)').bind(ev.id, a, b).all<{ id: string; ign: string }>()).results;
      const ea = entries.find((e) => e.ign === a)?.id, eb = entries.find((e) => e.ign === b)?.id;
      if (!ea || !eb) continue;
      const multi = isMulti(rules);
      const pairs = multi ? await getPairs(ev.id) : [];
      const ca = competitorOf(pairs, ea, multi), cb = competitorOf(pairs, eb, multi);
      const m = ca && cb ? openMatchBetween(JSON.parse(ev.bracket_json!).matches ?? [], ca, cb) : null;
      if (m) return json({ public: true, event: ev.slug, match: m.id });
    } catch { /* a broken event never blocks the answer */ }
  }
  return json(NO);
};
