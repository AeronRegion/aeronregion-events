// One-time import of the old Challonge events (Grant, 09 DEC 2026). Admins only; POST from a signed-in admin's browser.
// Each event is created finished, with its players as accounts (existing in-game names are reused, everyone else gets a bot account)
// and the bracket rebuilt from every Challonge result (scripts/challonge.ts writes src/data/challonge-import.json). Safe to run twice: events already imported are skipped.
import type { APIRoute } from 'astro';
import { db, uid, log, isAdmin } from '../../../lib/server';
import { defaultRules, formatLabel } from '../../../lib/rules';
import DATA from '../../../data/challonge-import.json';

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'event';

export const POST: APIRoute = async ({ locals }) => {
  const user = locals.user;
  if (!isAdmin(user)) return json({ error: 'Admins only.' }, 403);
  const done: string[] = [], skipped: string[] = [];
  for (const t of DATA as any[]) {
    const marker = `challonge.com/${t.challonge}`;
    if (await db().prepare('SELECT 1 FROM events WHERE rules_url = ?').bind(`https://${marker}`).first()) { skipped.push(t.name); continue; }
    let slug = slugify(t.name), n = 1;
    while (await db().prepare('SELECT 1 FROM events WHERE slug = ?').bind(slug).first()) slug = `${slugify(t.name).slice(0, 44)}-${++n}`;
    const r = defaultRules();
    r.team.gimmicks = { mega: null, tera: null, dynamax: null }; // Challonge doesn't say, so nothing is listed
    const vgc = /vgc|reg/i.test(t.name), doubles = t.teams || /double|multibattle/i.test(t.name);
    r.style = vgc ? 'vgc' : doubles ? 'doubles' : 'singles'; r.bring = vgc ? '6p4' : '6v6'; r.format = formatLabel(r);
    r.bracket = { ...r.bracket, type: t.type, seeding: 'signup', grandFinalReset: true };
    const id = uid();
    await db().prepare("INSERT INTO events (id, slug, name, description, rules_json, rules_url, status, starts_at, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, 'done', ?, ?, ?)")
      .bind(id, slug, t.name, `Played on Challonge before AR Events existed. The original bracket: https://${marker}`, JSON.stringify(r), `https://${marker}`, t.date, user!.id, t.date.replace('T', ' ').slice(0, 19)).run();
    // players: reuse an account with the same in-game name, else a bot account
    const map: Record<string, string> = {};
    for (let i = 0; i < t.players.length; i++) {
      const name = String(t.players[i]).slice(0, 48);
      let u = await db().prepare('SELECT id, nickname FROM users WHERE lower(ign) = lower(?) LIMIT 1').bind(name).first<{ id: string; nickname: string | null }>();
      if (!u) { const uidv = uid(); await db().prepare("INSERT INTO users (id, name, ign, role) VALUES (?, ?, ?, 'bot')").bind(uidv, name, name).run(); u = { id: uidv, nickname: null }; }
      const eid = uid();
      map[`p${i}`] = eid;
      await db().prepare("INSERT INTO entries (id, event_id, user_id, ign, nick, created_at) VALUES (?, ?, ?, ?, ?, datetime(?, ?))").bind(eid, id, u.id, name, u.nickname ?? null, t.date.replace('T', ' ').slice(0, 19), `+${i} seconds`).run(); // created_at in seed order, so the Players list keeps the seeding
    }
    const br = JSON.parse(JSON.stringify(t.bracket).replace(/"p(\d+)"/g, (_, k) => JSON.stringify(map[`p${k}`])));
    await db().prepare('UPDATE events SET bracket_json = ? WHERE id = ?').bind(JSON.stringify(br), id).run();
    await log(id, user!.id, 'import', `Challonge ${t.challonge}, ${t.players.length} players`);
    done.push(t.name);
  }
  return json({ imported: done, skipped });
};
