// Staff unpublish: DELETE /api/replays/<id> with the same Bearer token as uploads. 503 until the secret is set.
import type { APIRoute } from 'astro';
import { E } from '../../../lib/server';
import { ID_RE } from '../../../lib/replay';
import { deleteReplay, tokenOk } from '../../../lib/replaystore';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export const DELETE: APIRoute = async ({ params, request }) => {
  const secret = E.REPLAY_UPLOAD_TOKEN ?? '';
  if (!secret) return json({ error: 'Replay uploads are not set up yet' }, 503);
  if (!tokenOk(request.headers.get('Authorization'), secret)) return json({ error: 'Bad token' }, 401);
  const id = params.id ?? '';
  if (!ID_RE.test(id)) return json({ error: 'Bad id' }, 400);
  return (await deleteReplay(id)) ? json({ deleted: id }) : json({ error: 'No such replay' }, 404);
};
