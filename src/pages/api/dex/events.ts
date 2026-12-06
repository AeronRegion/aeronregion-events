// Public list of AR events for the ARdex Teambuilder's Format picker (Grant, 06 DEC 2026: "allow for regulation AND events
// to sort in ardex teambuilder"): every non-draft event, newest first, with the Pokémon its rules allow (ARdex names).
import type { APIRoute } from 'astro';
import { db, E } from '../../../lib/server';
import { DEX_ORIGIN } from '../../../lib/teamsync';
import { normalizeRules } from '../../../lib/rules';
import { mons } from '../../../lib/dex';
import { usable } from '../../../lib/team';

const origin = (o: string | null) => (o === DEX_ORIGIN || (E.DEV_LOGIN === '1' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(o ?? '')) ? o! : DEX_ORIGIN);

export const GET: APIRoute = async ({ request }) => {
  const rows = (await db().prepare(`SELECT slug, name, status, starts_at, rules_json FROM events WHERE status NOT IN ('draft', 'cancelled') ORDER BY status = 'done', COALESCE(starts_at, created_at) DESC LIMIT 50`).all<any>()).results;
  const events = rows.map((r) => {
    const t = normalizeRules(JSON.parse(r.rules_json)).team;
    return { slug: r.slug, name: r.name, done: r.status === 'done', legal: mons.filter((m) => usable(m, t)).map((m) => m.n) };
  });
  return new Response(JSON.stringify({ events }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300', 'Access-Control-Allow-Origin': origin(request.headers.get('Origin')), Vary: 'Origin' } });
};
