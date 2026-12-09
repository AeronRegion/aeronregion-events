import { defineMiddleware } from 'astro:middleware';
import { userFromToken, ensureLeagueColumns, SESSION_COOKIE } from './lib/server';

export const onRequest = defineMiddleware(async (ctx, next) => {
  ctx.locals.user = null;
  const path = ctx.url.pathname;
  // static files don't need the account lookup
  if (!/\.[a-z0-9]+$/i.test(path)) await ensureLeagueColumns();
  if (!/\.[a-z0-9]+$/i.test(path)) ctx.locals.user = await userFromToken(ctx.cookies.get(SESSION_COOKIE)?.value);
  const res = await next();
  // security headers on every response (robustness pass, 09 DEC 2026); no CSP yet: the pages use inline scripts
  const h: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Strict-Transport-Security': 'max-age=31536000',
  };
  try { for (const [k, v] of Object.entries(h)) if (!res.headers.has(k)) res.headers.set(k, v); return res; }
  catch { const nh = new Headers(res.headers); for (const [k, v] of Object.entries(h)) if (!nh.has(k)) nh.set(k, v); return new Response(res.body, { status: res.status, statusText: res.statusText, headers: nh }); }
});
