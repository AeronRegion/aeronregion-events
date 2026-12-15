// Draw actions: roll, redraw one, keep/pick. All randomness happens here and is saved straight away.
import type { APIRoute } from 'astro';
import { getEvent, getEntry, getEntryById, getEntries, db, regOpen, log, rememberDraw, runsEvent, getPairs } from '../../lib/server';
import { isMulti } from '../../lib/rules';
import { partnerOf } from '../../lib/pairs';
import { roll, redraw, pick, fullyRevealed, publicDraw } from '../../lib/draw';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const POST: APIRoute = async ({ request, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Sign in first.' }, 401);
  const body = await request.json<{ slug: string; action: 'roll' | 'redraw' | 'pick' | 'reveal'; as?: string | null; which?: string | null; chosen?: string[] }>().catch(() => null);
  if (!body) return json({ error: 'Bad request.' }, 400);
  const ev = await getEvent(body.slug);
  if (!ev || ev.rules.draw.kind === 'none') return json({ error: 'This event has no draw.' }, 404);
  if (!regOpen(ev)) return json({ error: 'Registration is closed.' }, 409);
  // a host standing in for a player or test bot draws for them
  const entry = body.as && runsEvent(user, ev) ? await getEntryById(ev.id, body.as) : await getEntry(ev.id, user.id);
  if (!entry) return json({ error: 'Sign up first.' }, 409);
  // Multi Battles (Grant, 15 DEC 2026): a pair draws together, once paired; the draw is saved on both partners
  const entries = await getEntries(ev.id);
  let partner = null as (typeof entries)[number] | null;
  if (isMulti(ev.rules)) {
    const pid = partnerOf(await getPairs(ev.id), entry.id);
    if (!pid) return json({ error: 'Pair up first: in Multi Battles you and your partner draw together. Invite a partner on the Players page.' }, 409);
    partner = entries.find((e) => e.id === pid) ?? null;
  }
  const mine = new Set([entry.id, partner?.id]);
  const taken = ev.rules.draw.unique ? entries.filter((e) => !mine.has(e.id)).flatMap((e) => e.draw?.kept ?? []) : [];
  try {
    let st;
    if (body.action === 'roll') {
      if (entry.draw) return json({ error: 'You already drew.', draw: publicDraw(entry.draw) }, 409);
      st = roll(ev.rules.draw, taken);
    } else if (body.action === 'reveal') {
      // open the next one (it was decided and saved on the first click; this only records that it has been shown)
      if (!entry.draw) return json({ error: 'Draw first.' }, 409);
      st = { ...entry.draw, revealed: Math.min(entry.draw.drawn.length, (entry.draw.revealed ?? entry.draw.drawn.length) + 1) };
    } else if (body.action === 'redraw') st = redraw(ev.rules.draw, entry.draw!, body.which ?? null, taken);
    else {
      if (!fullyRevealed(entry.draw)) return json({ error: 'Open all of your draw first.' }, 409);
      st = pick(ev.rules.draw, entry.draw!, body.chosen ?? [], taken);
    }
    // Only write if the saved draw is still the one we started from (stops double-clicks from drawing twice)
    const res = await db().prepare('UPDATE entries SET draw_json = ? WHERE id = ? AND COALESCE(draw_json, \'\') = ?')
      .bind(JSON.stringify(st), entry.id, entry.draw ? JSON.stringify(entry.draw) : '').run();
    if (!res.meta.changes) return json({ error: 'Your draw changed in another tab. Reload the page.' }, 409);
    await rememberDraw(ev.id, entry.user_id, entry.ign, JSON.stringify(st));
    if (partner) { // same draw for the partner
      await db().prepare('UPDATE entries SET draw_json = ? WHERE id = ?').bind(JSON.stringify(st), partner.id).run();
      await rememberDraw(ev.id, partner.user_id, partner.ign, JSON.stringify(st));
    }
    await log(ev.id, user.id, `draw:${body.action}`, `${st.drawn.join(' ')}${st.redrawn ? ` (redrew ${st.redrawn.from} -> ${st.redrawn.to})` : ''}${st.kept.length ? ` kept ${st.kept.join(' ')}` : ''}`);
    return json({ draw: publicDraw(st), total: st.drawn.length });
  } catch (e: any) {
    return json({ error: e.message }, 409);
  }
};
