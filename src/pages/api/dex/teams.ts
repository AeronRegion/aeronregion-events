// ARdex Teambuilder teams saved to an AR account, so they follow you between devices.
// Called from dex.aeronregion.net with credentials (same site, so the sign-in cookie comes along).
// GET: {user, teams, gone} or 401 when signed out. POST {teams, gone}: merges and returns the result.
import type { APIRoute } from 'astro';
import { db, E } from '../../../lib/server';
import { clean, merge, DEX_ORIGIN, type TeamStore } from '../../../lib/teamsync';

const allowed = (origin: string | null) =>
  !!origin && (origin === DEX_ORIGIN || (E.DEV_LOGIN === '1' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)));

const cors = (origin: string | null): Record<string, string> => (allowed(origin)
  ? { 'Access-Control-Allow-Origin': origin!, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' }
  : { Vary: 'Origin' });

const json = (body: unknown, origin: string | null, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(origin) } });

async function load(userId: string): Promise<TeamStore> {
  const row = await db().prepare('SELECT teams_json, gone_json FROM dex_teams WHERE user_id = ?').bind(userId).first<{ teams_json: string; gone_json: string }>();
  return row ? clean({ teams: JSON.parse(row.teams_json), gone: JSON.parse(row.gone_json) }) : { teams: [], gone: [] };
}

const who = (u: NonNullable<App.Locals['user']>) => ({ name: u.nickname || u.name, ign: u.ign, avatar: u.avatar });

export const OPTIONS: APIRoute = ({ request }) => new Response(null, { status: 204, headers: cors(request.headers.get('Origin')) });

export const GET: APIRoute = async ({ request, locals }) => {
  const origin = request.headers.get('Origin');
  if (!locals.user) return json({ user: null }, origin, 401);
  return json({ user: who(locals.user), ...(await load(locals.user.id)) }, origin);
};

export const POST: APIRoute = async ({ request, locals }) => {
  const origin = request.headers.get('Origin');
  // writes only from ARdex (or this site); stops other sites posting with the cookie
  if (origin && !allowed(origin) && origin !== new URL(request.url).origin) return json({ error: 'origin' }, origin, 403);
  if (!locals.user) return json({ user: null }, origin, 401);
  const text = await request.text();
  if (text.length > 2_000_000) return json({ error: 'Too much data' }, origin, 413);
  let body: unknown = null; try { body = JSON.parse(text); } catch {}
  const stored = await load(locals.user.id);
  const merged = merge(stored, clean(body));
  // nothing new from this device: skip the write
  if (JSON.stringify(merged) === JSON.stringify(stored)) return json({ user: who(locals.user), ...merged }, origin);
  await db().prepare(`INSERT INTO dex_teams (user_id, teams_json, gone_json, updated_at) VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(user_id) DO UPDATE SET teams_json = excluded.teams_json, gone_json = excluded.gone_json, updated_at = excluded.updated_at`)
    .bind(locals.user.id, JSON.stringify(merged.teams), JSON.stringify(merged.gone)).run();
  return json({ user: who(locals.user), ...merged }, origin);
};
