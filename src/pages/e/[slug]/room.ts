// The event's sheet room (made on first visit), then off to /sheets/e-<slug>.
import type { APIRoute } from 'astro';
import { getEvent, runsEvent } from '../../../lib/server';
import { eventRoom } from '../../../lib/rooms';

export const GET: APIRoute = async ({ params, locals, redirect }) => {
  const ev = await getEvent(params.slug!);
  if (!ev || (ev.status === 'draft' && !runsEvent(locals.user, ev))) return new Response('Event not found', { status: 404 });
  const room = await eventRoom(ev);
  return redirect(`/sheets/${room.slug}`);
};
