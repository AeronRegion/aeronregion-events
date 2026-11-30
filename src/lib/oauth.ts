// Discord and Google sign-in (OAuth 2 authorization code flow).
import { E } from './server';

export type Provider = 'discord' | 'google';
export const PROVIDERS: Record<Provider, { label: string; ready: () => boolean }> = {
  discord: { label: 'Discord', ready: () => !!(E.DISCORD_CLIENT_ID && E.DISCORD_CLIENT_SECRET) },
  google: { label: 'Google', ready: () => !!(E.GOOGLE_CLIENT_ID && E.GOOGLE_CLIENT_SECRET) },
};
const redirectUri = (origin: string, p: Provider) => `${origin}/auth/${p}/callback`;

export function authUrl(p: Provider, origin: string, state: string) {
  if (p === 'discord') return 'https://discord.com/oauth2/authorize?' + new URLSearchParams({ client_id: E.DISCORD_CLIENT_ID!, response_type: 'code', redirect_uri: redirectUri(origin, p), scope: 'identify', state, prompt: 'none' });
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: E.GOOGLE_CLIENT_ID!, response_type: 'code', redirect_uri: redirectUri(origin, p), scope: 'openid email profile', state, prompt: 'select_account' });
}

/** Exchanges the code and returns the profile. */
export async function profile(p: Provider, origin: string, code: string) {
  const tokenUrl = p === 'discord' ? 'https://discord.com/api/oauth2/token' : 'https://oauth2.googleapis.com/token';
  const id = p === 'discord' ? E.DISCORD_CLIENT_ID! : E.GOOGLE_CLIENT_ID!;
  const secret = p === 'discord' ? E.DISCORD_CLIENT_SECRET! : E.GOOGLE_CLIENT_SECRET!;
  const tok = await fetch(tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: 'authorization_code', code, redirect_uri: redirectUri(origin, p) }) });
  if (!tok.ok) throw new Error(`${p} sign-in failed (${tok.status})`);
  const { access_token } = await tok.json<{ access_token: string }>();
  if (p === 'discord') {
    const u = await (await fetch('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${access_token}` } })).json<any>();
    return { provider: p, pid: u.id as string, name: (u.global_name || u.username) as string, avatar: u.avatar ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=64` : null, email: null };
  }
  const u = await (await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${access_token}` } })).json<any>();
  return { provider: p, pid: u.sub as string, name: (u.name || u.email) as string, avatar: (u.picture as string) ?? null, email: u.email_verified ? (u.email as string) : null };
}
