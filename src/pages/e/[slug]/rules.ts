// The event's uploaded rules file (PDF, image or doc), served inline.
import type { APIRoute } from 'astro';
import { getEvent, runsEvent, db } from '../../../lib/server';

export const GET: APIRoute = async ({ params, locals }) => {
  const ev = await getEvent(params.slug!);
  if (!ev || (ev.status === 'draft' && !runsEvent(locals.user, ev))) return new Response('Not found', { status: 404 });
  const f = await db().prepare("SELECT name, type, data FROM files WHERE event_id = ? AND kind = 'rules' ORDER BY created_at DESC LIMIT 1").bind(ev.id).first<{ name: string; type: string; data: ArrayBuffer | number[] }>();
  if (!f) return new Response('No rules file', { status: 404 });
  const bytes = f.data instanceof ArrayBuffer ? new Uint8Array(f.data) : new Uint8Array(f.data);
  return new Response(bytes, { headers: {
    'Content-Type': f.type,
    'Content-Disposition': `inline; filename="${f.name.replace(/[^\w. -]/g, '_')}"`,
    'Cache-Control': 'private, max-age=60',
    'X-Content-Type-Options': 'nosniff',
  } });
};
