// Upload from the Minecraft mod: POST a finished battle (JSON, Bearer token). Contract shared with the mod; see lib/replay.ts.
// 503 until the REPLAY_UPLOAD_TOKEN secret is set. Same id twice = same answer, nothing changes.
import type { APIRoute } from 'astro';
import { E, db } from '../../../lib/server';
import { validateReplay, MAX_BYTES } from '../../../lib/replay';
import { saveReplay, tokenOk } from '../../../lib/replaystore';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export const POST: APIRoute = async ({ request }) => {
  const secret = E.REPLAY_UPLOAD_TOKEN ?? '';
  if (!secret) return json({ error: 'Replay uploads are not set up yet' }, 503);
  if (!tokenOk(request.headers.get('Authorization'), secret)) return json({ error: 'Bad token' }, 401);
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BYTES) return json({ error: 'Replay is over 2 MB' }, 413);
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BYTES) return json({ error: 'Replay is over 2 MB' }, 413);
  let body: unknown; try { body = JSON.parse(text); } catch { return json({ error: 'Body is not JSON' }, 400); }
  const v = validateReplay(body);
  if (!v.ok) return json({ error: v.error }, 400);
  // only link to events that exist (a wrong slug just leaves the replay unlinked)
  if (v.replay.event && !(await db().prepare('SELECT 1 FROM events WHERE slug = ?').bind(v.replay.event).first())) { v.replay.event = null; v.replay.match = null; }
  let created: boolean;
  try { created = await saveReplay(v.replay); }
  catch (e) { return e instanceof RangeError ? json({ error: e.message }, 413) : json({ error: 'Could not save' }, 500); }
  return json({ url: `${E.SITE_URL || 'https://events.aeronregion.net'}/replays/${v.replay.id}` }, created ? 201 : 200);
};

export const GET: APIRoute = () => json({ error: 'POST a replay' }, 405);
