import type { APIRoute } from 'astro';
import { authUrl, PROVIDERS, type Provider } from '../../../lib/oauth';
import { shortId } from '../../../lib/server';

export const GET: APIRoute = ({ params, url, cookies, redirect }) => {
  const p = params.provider as Provider;
  if (!PROVIDERS[p]?.ready()) return new Response(`${p} sign-in isn't set up yet.`, { status: 404 });
  const state = shortId(24);
  const next = url.searchParams.get('next') ?? '/';
  cookies.set('ev_oauth', JSON.stringify({ state, next: next.startsWith('/') && !next.startsWith('//') ? next : '/' }), { path: '/', httpOnly: true, secure: url.protocol === 'https:', sameSite: 'lax', maxAge: 600 });
  return redirect(authUrl(p, url.origin, state));
};
