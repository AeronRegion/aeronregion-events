import type { APIRoute } from 'astro';
import { endSession, SESSION_COOKIE } from '../lib/server';

export const POST: APIRoute = async ({ cookies, redirect }) => {
  await endSession(cookies.get(SESSION_COOKIE)?.value);
  cookies.delete(SESSION_COOKIE, { path: '/' });
  return redirect('/');
};
