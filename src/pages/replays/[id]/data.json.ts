// The whole battle as uploaded (teams + raw log), for anyone who wants to analyse it.
import type { APIRoute } from 'astro';
import { ID_RE } from '../../../lib/replay';
import { loadReplay } from '../../../lib/replaystore';

export const GET: APIRoute = async ({ params }) => {
  const id = params.id ?? '';
  const r = ID_RE.test(id) ? await loadReplay(id) : null;
  if (!r) return new Response('{"error":"No replay"}', { status: 404, headers: { 'Content-Type': 'application/json' } });
  return new Response(JSON.stringify(r), { headers: { 'Content-Type': 'application/json', 'Content-Disposition': `inline; filename="battle-${id}.json"`, 'Cache-Control': 'public, max-age=86400', 'X-Robots-Tag': 'noindex' } });
};
