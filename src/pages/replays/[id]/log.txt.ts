// Plain-text battle log (teams + turn by turn) that staff can download and share.
import type { APIRoute } from 'astro';
import { userFromToken, SESSION_COOKIE } from '../../../lib/server';
import { ID_RE, readableLog } from '../../../lib/replay';
import { canSeeReplay, loadReplay, dexNamer } from '../../../lib/replaystore';

export const GET: APIRoute = async ({ params, cookies, locals }) => {
  const id = params.id ?? '';
  // event battles stay hidden until the event is finished (paths with a file extension skip the middleware's sign-in lookup)
  const user = locals.user ?? await userFromToken(cookies.get(SESSION_COOKIE)?.value);
  const r = ID_RE.test(id) && (await canSeeReplay(id, user)) ? await loadReplay(id) : null;
  if (!r) return new Response('No replay', { status: 404 });
  return new Response(readableLog(r, dexNamer), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': `inline; filename="battle-${id}.txt"`, 'Cache-Control': 'private, max-age=300', 'X-Robots-Tag': 'noindex' } });
};
