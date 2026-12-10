// Live team check while typing (does not save).
import type { APIRoute } from 'astro';
import { getEvent, getEntry, getEntryById, runsEvent } from '../../lib/server';
import { checkTeam } from '../../lib/team';
import { resolveTeamText } from '../../lib/pokepaste';

export const POST: APIRoute = async ({ request, locals }) => {
  const body = await request.json<{ slug: string; text: string; as?: string | null }>().catch(() => null);
  const ev = body && (await getEvent(body.slug));
  if (!ev) return new Response('{}', { status: 404 });
  const entry = !locals.user ? null : body!.as && runsEvent(locals.user, ev) ? await getEntryById(ev.id, body!.as) : await getEntry(ev.id, locals.user.id);
  let text = String(body!.text).slice(0, 8000), source: string | null = null;
  try { ({ text, source } = await resolveTeamText(text)); } catch (e: any) {
    return new Response(JSON.stringify({ errors: [e.message], issues: [], species: [] }), { headers: { 'Content-Type': 'application/json' } });
  }
  const r = checkTeam(text, ev.rules, entry?.draw?.kept ?? []);
  return new Response(JSON.stringify({ errors: r.errors, issues: r.issues, species: r.sets.map((s) => s.species), source }), { headers: { 'Content-Type': 'application/json' } });
};
