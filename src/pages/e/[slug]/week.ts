// Hosts report a Draft League week battle (league home, Grant 19 DEC 2026). Body: week, a, b, wa, wb (games won), or clear=1.
import type { APIRoute } from 'astro';
import { getEvent, db, runsEvent, log, getDraft, ensureLeagueExtras } from '../../../lib/server';
import { buildSchedule } from '../../../lib/league';

export const POST: APIRoute = async ({ params, request, locals }) => {
  const ev = await getEvent(params.slug!);
  const user = locals.user;
  const out = (kind: 'ok' | 'bad', text: string, status = 200) => new Response(JSON.stringify({ kind, text }), { status, headers: { 'content-type': 'application/json' } });
  if (!ev || !ev.isLeague || !ev.league) return out('bad', 'No such league.', 404);
  if (!runsEvent(user, ev)) return out('bad', 'Only hosts can enter results.', 403);
  const f = await request.formData();
  const week = Number(f.get('week')), a = String(f.get('a') ?? ''), b = String(f.get('b') ?? '');
  const { state } = await getDraft(ev);
  const game = buildSchedule(state.teams.map((t) => t.id), ev.league.season, ev.id).find((g) => g.week === week && g.a === a && g.b === b);
  if (!game) return out('bad', 'That battle is not on the schedule any more. Reload the page.', 400);
  await ensureLeagueExtras();
  if (f.get('clear')) {
    await db().prepare('DELETE FROM league_matches WHERE event_id = ? AND week = ? AND a = ? AND b = ?').bind(ev.id, week, a, b).run();
    return out('ok', 'Cleared.');
  }
  const max = ev.league.season.bestOf === 3 ? 2 : 1;
  const wa = Math.max(0, Math.min(max, Math.round(Number(f.get('wa'))))), wb = Math.max(0, Math.min(max, Math.round(Number(f.get('wb')))));
  if (!(wa === max) === !(wb === max) || Number.isNaN(wa + wb)) return out('bad', `One side needs ${max} win${max > 1 ? 's' : ''}.`, 400);
  await db().prepare('INSERT INTO league_matches (event_id, week, a, b, wa, wb, by_user) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (event_id, week, a, b) DO UPDATE SET wa = excluded.wa, wb = excluded.wb, by_user = excluded.by_user, at = datetime(\'now\')')
    .bind(ev.id, week, a, b, wa, wb, user!.id).run();
  const nm = (id: string) => state.teams.find((t) => t.id === id)?.name ?? '?';
  await log(ev.id, user!.id, 'week result', `Week ${week}: ${nm(a)} ${wa}–${wb} ${nm(b)}`);
  return out('ok', 'Saved.');
};
