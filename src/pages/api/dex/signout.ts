// Sign out from ARdex or the main site (fetch with credentials; a cross-site form POST would be stopped by Astro's origin check).
import type { APIRoute } from 'astro';
import { endSession, SESSION_COOKIE, E } from '../../../lib/server';
import { DEX_ORIGIN, MAIN_ORIGIN } from '../../../lib/teamsync';

const ok = (o: string | null) => !!o && (o === DEX_ORIGIN || o === MAIN_ORIGIN || (E.DEV_LOGIN === '1' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(o)));
const h = (o: string | null): Record<string, string> => (ok(o) ? { 'Access-Control-Allow-Origin': o!, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' } : { Vary: 'Origin' });

export const OPTIONS: APIRoute = ({ request }) => new Response(null, { status: 204, headers: h(request.headers.get('Origin')) });
export const POST: APIRoute = async ({ request, cookies }) => {
  const o = request.headers.get('Origin');
  if (!ok(o)) return new Response('{}', { status: 403 });
  await endSession(cookies.get(SESSION_COOKIE)?.value);
  cookies.delete(SESSION_COOKIE, { path: '/' });
  return new Response('{}', { headers: { 'Content-Type': 'application/json', ...h(o) } });
};
