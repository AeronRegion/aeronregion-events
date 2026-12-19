// The whole battle as uploaded (teams + raw log), for anyone who wants to analyse it.
import type { APIRoute } from 'astro';
import { userFromToken, SESSION_COOKIE } from '../../../lib/server';
import { ID_RE, DROP_LINE } from '../../../lib/replay';
import { canSeeReplay, loadReplay } from '../../../lib/replaystore';

export const GET: APIRoute = async ({ params, cookies, locals }) => {
  const id = params.id ?? '';
  // event battles stay hidden until the event is finished (paths with a file extension skip the middleware's sign-in lookup)
  const user = locals.user ?? await userFromToken(cookies.get(SESSION_COOKIE)?.value);
  const r = ID_RE.test(id) && (await canSeeReplay(id, user)) ? await loadReplay(id) : null;
  if (!r) return new Response('{"error":"No replay"}', { status: 404, headers: { 'Content-Type': 'application/json' } });
  return new Response(JSON.stringify({ ...r, log: r.log.filter((l) => !DROP_LINE.test(l)) }), { headers: { 'Content-Type': 'application/json', 'Content-Disposition': `inline; filename="battle-${id}.json"`, 'Cache-Control': 'private, max-age=300', 'X-Robots-Tag': 'noindex' } });
};
