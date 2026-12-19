// Plain-text battle log (teams + turn by turn) that staff can download and share.
import type { APIRoute } from 'astro';
import { ID_RE, readableLog } from '../../../lib/replay';
import { loadReplay, dexNamer } from '../../../lib/replaystore';

export const GET: APIRoute = async ({ params }) => {
  const id = params.id ?? '';
  const r = ID_RE.test(id) ? await loadReplay(id) : null;
  if (!r) return new Response('No replay', { status: 404 });
  return new Response(readableLog(r, dexNamer), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': `inline; filename="battle-${id}.txt"`, 'Cache-Control': 'public, max-age=86400', 'X-Robots-Tag': 'noindex' } });
};
