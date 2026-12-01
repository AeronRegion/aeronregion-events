// Local testing only: sign in as a named test account. Off unless DEV_LOGIN=1 (never set it in production).
import type { APIRoute } from 'astro';
import { safeNext } from '../../lib/teamsync';
import { E, upsertUser, createSession, SESSION_COOKIE, db } from '../../lib/server';

export const GET: APIRoute = async ({ url, cookies, redirect }) => {
  if (E.DEV_LOGIN !== '1') return new Response('Not found', { status: 404 });
  const name = url.searchParams.get('name') ?? 'Tester';
  const user = await upsertUser({ provider: 'discord', pid: 'dev-' + name, name, avatar: null, email: null }, null);
  const role = url.searchParams.get('role');
  if (role) await db().prepare('UPDATE users SET role = ? WHERE id = ?').bind(role, user.id).run();
  if (!user.ign) await db().prepare('UPDATE users SET ign = ? WHERE id = ?').bind(name, user.id).run();
  const s = await createSession(user.id);
  cookies.set(SESSION_COOKIE, s.token, { path: '/', httpOnly: true, sameSite: 'lax' });
  return redirect(safeNext(url.searchParams.get('next'), ['http://localhost:4322']));
};
