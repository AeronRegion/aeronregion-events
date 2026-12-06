// Who is signed in, for ARdex and the main site's Sign in menu: {user: {name, role}} or 401 when signed out.
// ARdex's Admin section is only for Grant (03 DEC 2026: "just me"): `owner` is true for the account ids listed in
// DEX_ADMIN_USERS (wrangler.jsonc vars, comma separated). Everyone else, other admins included, gets owner: false.
import type { APIRoute } from 'astro';
import { E } from '../../../lib/server';
import { DEX_ORIGIN, MAIN_ORIGIN } from '../../../lib/teamsync';

const allowed = (origin: string | null) =>
  !!origin && (origin === DEX_ORIGIN || origin === MAIN_ORIGIN || (E.DEV_LOGIN === '1' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)));
const cors = (origin: string | null): Record<string, string> => (allowed(origin)
  ? { 'Access-Control-Allow-Origin': origin!, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' }
  : { Vary: 'Origin' });
const json = (body: unknown, origin: string | null, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(origin) } });

export const OPTIONS: APIRoute = ({ request }) => new Response(null, { status: 204, headers: cors(request.headers.get('Origin')) });

export const GET: APIRoute = ({ request, locals }) => {
  const origin = request.headers.get('Origin');
  if (!locals.user) return json({ user: null }, origin, 401);
  const owners = String(E.DEX_ADMIN_USERS ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  return json({ user: { id: locals.user.id, name: locals.user.nickname || locals.user.name, ign: locals.user.ign, role: locals.user.role, owner: owners.includes(locals.user.id) } }, origin);
};
