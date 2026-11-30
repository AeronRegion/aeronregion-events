// Lobby polling (GET ?since=<last chat id>, or ?view=<name> for admins) and actions (POST {action, ...}).
import type { APIRoute } from 'astro';
import { getRoom, context, state, act, viewTeam } from '../../../lib/rooms';

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export const GET: APIRoute = async ({ params, url, cookies, locals }) => {
  const room = await getRoom(params.slug!);
  if (!room) return json({ error: 'That room disappeared.' }, 404);
  const ctx = await context(room, cookies, locals.user);
  if (!ctx.canEnter) return json({ error: ctx.why ?? 'Enter the room password first.' }, 403);
  const view = url.searchParams.get('view');
  if (view) return json({ team: await viewTeam(ctx, view) });
  return json(await state(ctx, Number(url.searchParams.get('since') ?? 0) || 0));
};

export const POST: APIRoute = async ({ params, request, cookies, locals }) => {
  const room = await getRoom(params.slug!);
  if (!room) return json({ error: 'That room disappeared.' }, 404);
  const ctx = await context(room, cookies, locals.user);
  if (!ctx.canEnter) return json({ error: ctx.why ?? 'Enter the room password first.' }, 403);
  const body = await request.json().catch(() => ({}));
  const error = await act(ctx, cookies, body);
  return json(error ? { error } : { ok: true }, error ? 409 : 200);
};
