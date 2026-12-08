import { defineMiddleware } from 'astro:middleware';
import { userFromToken, ensureLeagueColumns, SESSION_COOKIE } from './lib/server';

export const onRequest = defineMiddleware(async (ctx, next) => {
  ctx.locals.user = null;
  const path = ctx.url.pathname;
  // static files don't need the account lookup
  if (!/\.[a-z0-9]+$/i.test(path)) await ensureLeagueColumns();
  if (!/\.[a-z0-9]+$/i.test(path)) ctx.locals.user = await userFromToken(ctx.cookies.get(SESSION_COOKIE)?.value);
  return next();
});
