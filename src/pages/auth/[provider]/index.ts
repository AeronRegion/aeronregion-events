import type { APIRoute } from 'astro';
import { authUrl, PROVIDERS, type Provider } from '../../../lib/oauth';
import { shortId, E } from '../../../lib/server';
import { safeNext } from '../../../lib/teamsync';

// local testing: ARdex's dev server
const devDex = 'http://localhost:4322';

export const GET: APIRoute = ({ params, url, cookies, redirect }) => {
  const p = params.provider as Provider;
  if (!PROVIDERS[p]?.ready()) return new Response(`${p} sign-in isn't set up yet.`, { status: 404 });
  const state = shortId(24);
  const next = safeNext(url.searchParams.get('next'), E.DEV_LOGIN === '1' ? [devDex] : []);
  cookies.set('ev_oauth', JSON.stringify({ state, next }), { path: '/', httpOnly: true, secure: url.protocol === 'https:', sameSite: 'lax', maxAge: 600 });
  return redirect(authUrl(p, url.origin, state));
};
