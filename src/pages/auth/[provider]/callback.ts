import type { APIRoute } from 'astro';
import { profile, PROVIDERS, type Provider } from '../../../lib/oauth';
import { upsertUser, createSession, SESSION_COOKIE } from '../../../lib/server';
import { isDexNext } from '../../../lib/teamsync';

export const GET: APIRoute = async ({ params, url, cookies, redirect, locals }) => {
  const p = params.provider as Provider;
  if (!PROVIDERS[p]?.ready()) return new Response('Not set up.', { status: 404 });
  let saved: { state: string; next: string } | null = null;
  try { saved = JSON.parse(cookies.get('ev_oauth')?.value ?? 'null'); } catch {}
  cookies.delete('ev_oauth', { path: '/' });
  const code = url.searchParams.get('code');
  if (!saved || !code || url.searchParams.get('state') !== saved.state) return redirect('/login?error=expired');
  try {
    const prof = await profile(p, url.origin, code);
    const user = await upsertUser(prof, locals.user);
    if (!locals.user || locals.user.id !== user.id) {
      const s = await createSession(user.id);
      cookies.set(SESSION_COOKIE, s.token, { path: '/', httpOnly: true, secure: url.protocol === 'https:', sameSite: 'lax', expires: new Date(s.expires) });
    }
    // back to ARdex straight away: the in-game name is only needed to enter an event (the entry page asks then)
    return redirect(user.ign || isDexNext(saved.next) ? saved.next : `/account?welcome=1&next=${encodeURIComponent(saved.next)}`);
  } catch (e) {
    console.error(e);
    return redirect('/login?error=failed');
  }
};
