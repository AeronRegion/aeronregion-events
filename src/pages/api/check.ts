// Live team check while typing (does not save).
import type { APIRoute } from 'astro';
import { getEvent, getEntry } from '../../lib/server';
import { checkTeam } from '../../lib/team';

export const POST: APIRoute = async ({ request, locals }) => {
  const body = await request.json<{ slug: string; text: string }>().catch(() => null);
  const ev = body && (await getEvent(body.slug));
  if (!ev) return new Response('{}', { status: 404 });
  const entry = locals.user ? await getEntry(ev.id, locals.user.id) : null;
  const r = checkTeam(String(body!.text).slice(0, 8000), ev.rules, entry?.draw?.kept ?? []);
  return new Response(JSON.stringify({ errors: r.errors, species: r.sets.map((s) => s.species) }), { headers: { 'Content-Type': 'application/json' } });
};
