// Team sheet rooms (teamsheets.app flow) on D1. Pages and /api/room/[slug] call these.
import type { AstroCookies } from 'astro';
import { db, uid, shortId, sha256, getEntry, getPairs, runsEvent, getEvent, type User, type Ev } from './server';
import { checkTeam, parseTeam, type PokeSet } from './team';
import { findMon } from './dex';
import { cardData } from './cards';
import { phase, acceptTimes, opponentOf, roomOpen, type RoomMatch } from './roomflow';
import { defaultRules, isMulti } from './rules';
import { competitorOf, pairOf } from './pairs';

export type Room = { id: string; slug: string; name: string; mode: 'closed' | 'open'; reveal_seconds: number; password_hash: string | null; access_key: string; admin_code_hash: string; event_id: string | null; created_by: string | null; created_at: string };
export type Player = { room_id: string; name: string; name_lc: string; user_id: string | null; token_hash: string; team_json: string; is_admin: number; muted: number; last_seen: number };

const lc = (s: string) => s.trim().toLowerCase();
const now = () => Date.now();
const accessCookie = (r: Room) => `ra_${r.slug}`;
const playerCookie = (r: Room) => `rp_${r.slug}`;
const cookieOpts = (secure: boolean) => ({ path: '/', httpOnly: true, sameSite: 'lax' as const, secure, maxAge: 60 * 60 * 24 * 30 });

export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
export const getRoom = (slug: string) => db().prepare('SELECT * FROM rooms WHERE slug = ?').bind(slug).first<Room>();
export const chat = (room: Room, text: string, name: string | null = null) =>
  db().prepare('INSERT INTO room_chat (room_id, name, text, at) VALUES (?, ?, ?, ?)').bind(room.id, name, text.slice(0, 300), now()).run();

/** Stand-alone rooms this account made in the last 24 hours. */
export const roomsMadeToday = (userId: string) => db().prepare("SELECT COUNT(*) AS n FROM rooms WHERE created_by = ? AND event_id IS NULL AND created_at > datetime('now', '-1 day')").bind(userId).first<{ n: number }>().then((r) => r?.n ?? 0);

export async function createRoom(opts: { name: string; password: string; mode: 'closed' | 'open'; revealMinutes: number; user: User | null }) {
  const code = shortId(8);
  let slug = slugify(opts.name) || shortId(6);
  if (await getRoom(slug)) slug = `${slug}-${shortId(4)}`;
  const room: Room = { id: uid(), slug, name: opts.name.slice(0, 60), mode: opts.mode, reveal_seconds: Math.max(60, Math.min(600, Math.round(opts.revealMinutes * 60))), password_hash: await sha256(`${slug}:${opts.password}`), access_key: shortId(32), admin_code_hash: await sha256(`${slug}:${code}`), event_id: null, created_by: opts.user?.id ?? null, created_at: '' };
  await db().prepare('INSERT INTO rooms (id, slug, name, mode, reveal_seconds, password_hash, access_key, admin_code_hash, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(room.id, room.slug, room.name, room.mode, room.reveal_seconds, room.password_hash, room.access_key, room.admin_code_hash, room.created_by).run();
  return { room, adminCode: code };
}

/** The event's room (made the first time someone opens it). Closed/open follows the event's sheet rule. */
export async function eventRoom(ev: Ev): Promise<Room> {
  const slug = `e-${ev.slug}`.slice(0, 48);
  const have = await getRoom(slug);
  const mode = ev.rules.sheets === 'open' ? 'open' : 'closed';
  // Event rooms show the sheets for 15 minutes (Grant, 30 NOV 2026)
  const REVEAL = 900;
  if (have) { if (have.mode !== mode || have.reveal_seconds !== REVEAL) await db().prepare('UPDATE rooms SET mode = ?, reveal_seconds = ? WHERE id = ?').bind(mode, REVEAL, have.id).run(); return { ...have, mode, reveal_seconds: REVEAL }; }
  await db().prepare(`INSERT OR IGNORE INTO rooms (id, slug, name, mode, reveal_seconds, password_hash, access_key, admin_code_hash, event_id, created_by) VALUES (?, ?, ?, ?, ${REVEAL}, NULL, ?, ?, ?, ?)`)
    .bind(uid(), slug, ev.name, mode, shortId(32), await sha256(shortId(16)), ev.id, ev.created_by).run();
  return (await getRoom(slug))!;
}

export const checkPassword = async (room: Room, password: string) => !!room.password_hash && room.password_hash === (await sha256(`${room.slug}:${password}`));
export const grantAccess = (room: Room, cookies: AstroCookies, secure: boolean) => cookies.set(accessCookie(room), room.access_key, cookieOpts(secure));
/** The creator's browser keeps the admin code so they're admin when they join. */
export const rememberCreator = (room: Room, code: string, cookies: AstroCookies, secure: boolean) => cookies.set(`rac_${room.slug}`, code, cookieOpts(secure));

export type Ctx = { room: Room; ev: Ev | null; user: User | null; me: Player | null; canEnter: boolean; host: boolean; why?: string; early?: boolean; entry?: Awaited<ReturnType<typeof getEntry>> };

/** Who's asking and what they may do. Event rooms: entrants with a submitted team, and hosts. Other rooms: the password cookie. */
export async function context(room: Room, cookies: AstroCookies, user: User | null): Promise<Ctx> {
  const ev = room.event_id ? await getEventById(room.event_id) : null;
  const host = !!ev && runsEvent(user, ev);
  let canEnter = false, early = false, why: string | undefined, entry: Ctx['entry'];
  if (ev) {
    if (!user) why = 'Sign in to enter this event\'s room.';
    else if (host) canEnter = true;
    else if (!roomOpen(ev)) { early = true; why = 'The room opens when sign-ups close, so teams stay hidden until then.'; }
    else { const e = entry = await getEntry(ev.id, user.id); canEnter = !!e?.sets?.length; if (!canEnter) why = e ? 'Submit your team for this event first.' : 'Only players signed up for this event can enter.'; }
  } else canEnter = cookies.get(accessCookie(room))?.value === room.access_key;
  const tok = cookies.get(playerCookie(room))?.value;
  let me = tok ? await db().prepare('SELECT * FROM room_players WHERE room_id = ? AND token_hash = ?').bind(room.id, await sha256(tok)).first<Player>() : null;
  // signed-in players are recognized on any device
  if (!me && user) me = await db().prepare('SELECT * FROM room_players WHERE room_id = ? AND user_id = ?').bind(room.id, user.id).first<Player>();
  return { room, ev, user, me, canEnter, host, why, early, entry };
}
async function getEventById(id: string) {
  const r = await db().prepare('SELECT slug FROM events WHERE id = ?').bind(id).first<{ slug: string }>();
  return r ? getEvent(r.slug) : null;
}

/** Join the lobby with a name and six Pokémon. Open rooms need full sets (like teamsheets.app). */
export async function join(ctx: Ctx, cookies: AstroCookies, secure: boolean, name: string, teamText: string): Promise<string | null> {
  const { room, ev, user } = ctx;
  if (!ctx.canEnter) return ctx.why ?? 'Enter the room password first.';
  let sets: PokeSet[];
  if (ev) {
    if (!user) return 'Sign in first.';
    const e = await getEntry(ev.id, user.id);
    if (!e?.sets?.length) { if (!ctx.host) return 'Submit your team for this event first.'; sets = []; } else sets = e.sets;
    name = e?.ign || user.ign || user.name;
  } else {
    name = (user?.ign || name).trim().slice(0, 32);
    if (!name) return 'Enter your in-game name.';
    const parsed = parseTeam(teamText);
    if (!parsed.length) return "Couldn't find any Pokémon in that paste.";
    const bad = parsed.filter((s) => !findMon(s.species)).map((s) => s.species);
    if (bad.length) return `Not recognized: ${bad.join(', ')}`;
    if (parsed.length > 6) return 'Six Pokémon at most.';
    const r = defaultRules();
    r.team = { ...r.team, size: parsed.length, fullSets: room.mode === 'open', require: { item: room.mode === 'open', ability: room.mode === 'open', moves: room.mode === 'open', tera: false }, banOHKO: false, bans: [], banMoves: [], banAbilities: [], banItems: [], restrictedMax: -1, speciesClause: false, itemClause: false };
    const c = checkTeam(teamText, r, []);
    if (room.mode === 'open') {
      const missing = c.sets.filter((s) => !s.item || !s.ability || !s.nature || s.moves.length < 4).map((s) => s.species);
      if (missing.length) return `This is an open-sheets room: every Pokémon needs its item, ability, nature and all four moves (missing on ${missing.join(', ')}).`;
    }
    sets = c.sets;
  }
  if (await db().prepare('SELECT 1 FROM room_bans WHERE room_id = ? AND name_lc = ?').bind(room.id, lc(name)).first()) return "You've been banned from this room.";
  const taken = await db().prepare('SELECT * FROM room_players WHERE room_id = ? AND name_lc = ?').bind(room.id, lc(name)).first<Player>();
  if (taken && taken.token_hash !== ctx.me?.token_hash && (!user || taken.user_id !== user.id)) return 'Someone is already in the lobby with that name.';
  const token = shortId(32);
  // the room creator is admin automatically (their browser kept the admin code), as are event hosts
  const savedCode = cookies.get(`rac_${room.slug}`)?.value;
  const creator = (!!user && room.created_by === user.id) || (!!savedCode && (await sha256(`${room.slug}:${savedCode}`)) === room.admin_code_hash);
  const admin = ctx.host || creator || !!taken?.is_admin;
  await db().prepare(`INSERT INTO room_players (room_id, name, name_lc, user_id, token_hash, team_json, is_admin, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (room_id, name_lc) DO UPDATE SET name = excluded.name, user_id = excluded.user_id, token_hash = excluded.token_hash, team_json = excluded.team_json, is_admin = MAX(is_admin, excluded.is_admin), last_seen = excluded.last_seen`)
    .bind(room.id, name, lc(name), user?.id ?? null, await sha256(token), JSON.stringify(sets), admin ? 1 : 0, now()).run();
  cookies.set(playerCookie(room), token, cookieOpts(secure));
  if (!taken) await chat(room, `${name} joined.`);
  return null;
}

const liveMatches = (room: Room) => db().prepare("SELECT * FROM room_matches WHERE room_id = ? AND status IN ('pending', 'live') ORDER BY id").bind(room.id).all<RoomMatch>().then((r) => r.results);
const matchOf = (ms: RoomMatch[], n: string) => ms.find((m) => (m.a === n || m.b === n) && !(m.status === 'live' && (m.a === n ? m.a_done : m.b_done)));

/** Write the "reveal has ended" chat line once, when a match moves into battle. */
async function settle(room: Room, ms: RoomMatch[], names: Map<string, string>) {
  const t = now();
  for (const m of ms) {
    if (m.status === 'live' && !m.revealed_note && phase(m, t) === 'battle') {
      const r = await db().prepare('UPDATE room_matches SET revealed_note = 1 WHERE id = ? AND revealed_note = 0').bind(m.id).run();
      if (r.meta.changes) await chat(room, `${names.get(m.a) ?? m.a} and ${names.get(m.b) ?? m.b}'s reveal has ended. Good luck!`);
      m.revealed_note = 1;
    }
  }
}

/** Everything the lobby page needs, from this player's point of view. */
export async function state(ctx: Ctx, sinceChat: number) {
  const { room } = ctx;
  if (ctx.me && now() - ctx.me.last_seen > 20_000) await db().prepare('UPDATE room_players SET last_seen = ? WHERE room_id = ? AND name_lc = ?').bind(now(), room.id, ctx.me.name_lc).run();
  const players = await withEventTeams(room, (await db().prepare('SELECT * FROM room_players WHERE room_id = ? ORDER BY name_lc').bind(room.id).all<Player>()).results, ctx.ev);
  const me = ctx.me ? players.find((p) => p.name_lc === ctx.me!.name_lc) ?? { ...ctx.me, team_json: room.event_id ? '[]' : ctx.me.team_json } : null; // with the current team and admin flag
  const names = new Map(players.map((p) => [p.name_lc, p.name]));
  const teamOf = new Map<string, PokeSet[]>(); // JSON.parse each team once per poll
  const team = (p: Player) => { let t = teamOf.get(p.name_lc); if (!t) teamOf.set(p.name_lc, t = JSON.parse(p.team_json)); return t!; };
  const ms = await liveMatches(room);
  await settle(room, ms, names);
  const t = now();
  const status = (p: Player) => { const m = matchOf(ms, p.name_lc); if (!m) return 'lobby'; const ph = phase(m, t); return ph === 'pending' ? 'challenge' : ph === 'over' ? 'lobby' : 'battle'; };
  const mine = me ? matchOf(ms, me.name_lc) : undefined;
  let match: any = null;
  if (mine && me) {
    const ph = phase(mine, t);
    const oppLc = opponentOf(mine, me.name_lc);
    const opp = players.find((p) => p.name_lc === oppLc);
    const show = ph === 'reveal' || ph === 'battle';
    match = {
      id: mine.id, phase: ph, incoming: mine.b === me.name_lc, opponent: names.get(oppLc) ?? oppLc,
      revealAt: mine.reveal_at, revealUntil: mine.reveal_until, readyMe: mine.a === me.name_lc ? !!mine.a_ready : !!mine.b_ready, readyOpp: mine.a === me.name_lc ? !!mine.b_ready : !!mine.a_ready,
      mySheet: show ? cardData(team(me), room.mode === 'closed') : null,
      oppSheet: show && opp ? cardData(team(opp), room.mode === 'closed') : null,
    };
  }
  // In an event, point each player at their next bracket match
  // Multi Battles: the bracket holds pairs (id = inviter's entry), so both opposing players are marked
  const bracketOpp = me ? await bracketOpponents(ctx) : [];
  const chatRows = (await db().prepare('SELECT id, name, text, at FROM room_chat WHERE room_id = ? AND id > ? ORDER BY id DESC LIMIT 80').bind(room.id, sinceChat).all()).results.reverse();
  const isAdmin = ctx.ev ? ctx.host : !!me?.is_admin || ctx.host;
  const bans = isAdmin ? (await db().prepare('SELECT name FROM room_bans WHERE room_id = ?').bind(room.id).all<{ name: string }>()).results.map((b) => b.name) : [];
  return {
    now: t, room: { name: room.name, slug: room.slug, mode: room.mode, revealSeconds: room.reveal_seconds, event: ctx.ev ? { name: ctx.ev.name, slug: ctx.ev.slug } : null },
    me: me ? { name: me.name, admin: isAdmin, muted: !!me.muted, count: team(me).length, team: cardData(team(me), false) } : null,
    players: players.map((p) => ({ name: p.name, status: status(p), admin: !!p.is_admin, muted: !!p.muted, away: t - p.last_seen > 90_000, count: team(p).length, me: p.name_lc === me?.name_lc, bracket: bracketOpp.includes(p.name_lc) })),
    match, chat: chatRows, bans,
  };
}

/** Lobby actions. Returns an error message or null. */
export async function act(ctx: Ctx, cookies: AstroCookies, body: any): Promise<string | null> {
  const { room, me } = ctx;
  if (!me) return 'Join the lobby first.';
  const t = now();
  const ms = await liveMatches(room);
  const mine = matchOf(ms, me.name_lc);
  const target = body.name ? await db().prepare('SELECT * FROM room_players WHERE room_id = ? AND name_lc = ?').bind(room.id, lc(String(body.name))).first<Player>() : null;
  const isAdmin = ctx.ev ? ctx.host : !!me.is_admin || ctx.host; // event rooms: admin = runs the event right now
  switch (body.action) {
    case 'challenge': {
      if (!target) return "That player isn't in the lobby anymore.";
      if (target.name_lc === me.name_lc) return "You can't challenge yourself.";
      // Event rooms (Grant, 15 DEC 2026: players must not see other players' sheets): a player can only challenge their
      // current bracket opponent, so a challenge can't be used to look at anyone else's team. Hosts can challenge anyone.
      if (ctx.ev && !ctx.host) {
        if (!ctx.ev.bracket) return 'Challenges open once the bracket starts: you can only battle your bracket opponent.';
        if (!(await bracketOpponents(ctx)).includes(target.name_lc)) return 'You can only challenge your current bracket opponent.';
      }
      if (mine) return 'Finish your current challenge or battle first.';
      const theirs = matchOf(ms, target.name_lc);
      if (theirs) return phase(theirs, t) === 'pending' ? 'That player already has a challenge open.' : 'That player is currently in a battle.';
      await db().prepare('INSERT INTO room_matches (room_id, a, b, created_at) VALUES (?, ?, ?, ?)').bind(room.id, me.name_lc, target.name_lc, t).run();
      return null;
    }
    case 'cancel':
      if (mine?.status !== 'pending') return null;
      await db().prepare("UPDATE room_matches SET status = 'cancelled' WHERE id = ? AND status = 'pending'").bind(mine.id).run();
      return null;
    case 'decline':
      if (mine?.status !== 'pending' || mine.b !== me.name_lc) return null;
      await db().prepare("UPDATE room_matches SET status = 'declined' WHERE id = ? AND status = 'pending'").bind(mine.id).run();
      return null;
    case 'accept': {
      if (mine?.status !== 'pending' || mine.b !== me.name_lc) return 'That challenge is gone.';
      const times = acceptTimes(t, room.reveal_seconds);
      const r = await db().prepare("UPDATE room_matches SET status = 'live', reveal_at = ?, reveal_until = ? WHERE id = ? AND status = 'pending'").bind(times.reveal_at, times.reveal_until, mine.id).run();
      if (r.meta.changes) {
        const a = await db().prepare('SELECT name FROM room_players WHERE room_id = ? AND name_lc = ?').bind(room.id, mine.a).first<{ name: string }>();
        await chat(room, `${a?.name ?? mine.a} and ${me.name} are matched.`);
      }
      return null;
    }
    case 'ready':
      if (mine?.status !== 'live') return null;
      await db().prepare(`UPDATE room_matches SET ${mine.a === me.name_lc ? 'a_ready' : 'b_ready'} = 1 WHERE id = ?`).bind(mine.id).run();
      return null;
    case 'end': {
      if (mine?.status !== 'live' || phase(mine, t) !== 'battle') return null;
      await db().prepare(`UPDATE room_matches SET ${mine.a === me.name_lc ? 'a_done' : 'b_done'} = 1 WHERE id = ?`).bind(mine.id).run();
      await db().prepare("UPDATE room_matches SET status = 'done' WHERE id = ? AND a_done = 1 AND b_done = 1").bind(mine.id).run();
      await chat(room, `${me.name}'s battle has ended.`);
      return null;
    }
    case 'endfor': {
      // Hosts/admins end someone's battle for both players (e.g. a player left without clicking End battle)
      if (!isAdmin) return 'Admins only.';
      if (!target) return "That player isn't in the lobby anymore.";
      const tm = matchOf(ms, target.name_lc);
      if (!tm || tm.status !== 'live') return "That player isn't in a battle.";
      await db().prepare("UPDATE room_matches SET a_done = 1, b_done = 1, status = 'done' WHERE id = ? AND status = 'live'").bind(tm.id).run();
      await chat(room, `An admin ended ${target.name}'s battle.`);
      return null;
    }
    case 'chat': {
      const text = String(body.text ?? '').trim();
      if (!text) return null;
      if (me.muted) return "You're muted and can't send messages.";
      await chat(room, text, me.name);
      return null;
    }
    case 'leave':
      if (mine && phase(mine, t) !== 'pending') return "You're in a battle. End it first.";
      if (mine) await db().prepare("UPDATE room_matches SET status = 'cancelled' WHERE id = ?").bind(mine.id).run();
      await db().prepare('DELETE FROM room_players WHERE room_id = ? AND name_lc = ?').bind(room.id, me.name_lc).run();
      cookies.delete(playerCookie(room), { path: '/' });
      await chat(room, `${me.name} left.`);
      return null;
    case 'admincode': {
      if ((await sha256(`${room.slug}:${String(body.code ?? '').trim()}`)) !== room.admin_code_hash) return 'Wrong admin code.';
      await db().prepare('UPDATE room_players SET is_admin = 1 WHERE room_id = ? AND name_lc = ?').bind(room.id, me.name_lc).run();
      await chat(room, `${me.name} is now an admin.`);
      return null;
    }
    case 'kick': case 'ban': case 'mute': case 'unmute': {
      if (!isAdmin) return 'Admins only.';
      if (!target) return "That player isn't in the lobby anymore.";
      if (body.action === 'mute' || body.action === 'unmute') {
        await db().prepare('UPDATE room_players SET muted = ? WHERE room_id = ? AND name_lc = ?').bind(body.action === 'mute' ? 1 : 0, room.id, target.name_lc).run();
        await chat(room, `${target.name} was ${body.action}d by an admin.`);
        return null;
      }
      const tm = matchOf(ms, target.name_lc);
      if (tm) await db().prepare("UPDATE room_matches SET status = 'cancelled' WHERE id = ?").bind(tm.id).run();
      await db().prepare('DELETE FROM room_players WHERE room_id = ? AND name_lc = ?').bind(room.id, target.name_lc).run();
      if (body.action === 'ban') await db().prepare('INSERT OR IGNORE INTO room_bans (room_id, name_lc, name) VALUES (?, ?, ?)').bind(room.id, target.name_lc, target.name).run();
      await chat(room, `${target.name} was ${body.action === 'ban' ? 'banned' : 'removed'} by an admin.`);
      return null;
    }
    case 'unban': {
      if (!isAdmin) return 'Admins only.';
      await db().prepare('DELETE FROM room_bans WHERE room_id = ? AND name_lc = ?').bind(room.id, lc(String(body.name ?? ''))).run();
      await chat(room, `${String(body.name)} was unbanned by an admin.`);
      return null;
    }
  }
  return 'Unknown action.';
}

/** Event rooms always show each player's CURRENT submitted team (they may have joined the lobby before submitting). */
async function withEventTeams(room: Room, players: Player[], ev?: Ev | null): Promise<Player[]> {
  if (!room.event_id) return players;
  const rows = (await db().prepare('SELECT user_id, team_json FROM entries WHERE event_id = ? AND team_json IS NOT NULL').bind(room.event_id).all<{ user_id: string; team_json: string }>()).results;
  const byUser = new Map(rows.map((r) => [r.user_id, r.team_json]));
  // who is admin in an event room follows the site right now (creator, event hosts, admins, moderators), not when they joined
  const ids = players.map((p) => p.user_id).filter(Boolean) as string[];
  const roles = ids.length ? new Map((await db().prepare(`SELECT id, role FROM users WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all<{ id: string; role: string }>()).results.map((u) => [u.id, u.role])) : new Map();
  const runs = (uid: string | null) => !!uid && !!ev && (ev.created_by === uid || ev.hosts.includes(uid) || ['admin', 'moderator'].includes(roles.get(uid) ?? ''));
  // Only people who are in the event now: entrants show their CURRENT team (never an old one), people running it show
  // with no team. Anyone who left or was removed drops out of the lobby.
  return players
    .filter((p) => (p.user_id && byUser.has(p.user_id)) || runs(p.user_id))
    .map((p) => ({ ...p, team_json: p.user_id && byUser.has(p.user_id) ? byUser.get(p.user_id)! : '[]', is_admin: ev ? (runs(p.user_id) ? 1 : 0) : p.is_admin }));
}

/** In-game names (lowercase) of the signed-in player's opponents in their next unplayed bracket match. Multi: both opposing players. */
async function bracketOpponents(ctx: Ctx): Promise<string[]> {
  if (!ctx.ev?.bracket || !ctx.user) return [];
  const e = ctx.entry !== undefined ? ctx.entry : await getEntry(ctx.ev.id, ctx.user.id);
  const multi = isMulti(ctx.ev.rules);
  const pairs = multi && e ? await getPairs(ctx.ev.id) : [];
  const cid = e ? competitorOf(pairs, e.id, multi) : null;
  const bm = cid && ctx.ev.bracket.matches.find((m) => !m.win && (m.a === cid || m.b === cid) && m.a && m.b && m.a !== 'BYE' && m.b !== 'BYE');
  if (!bm) return [];
  const opp = bm.a === cid ? bm.b! : bm.a!;
  const ids = multi ? (pairOf(pairs, opp) ? [pairOf(pairs, opp)!.a, pairOf(pairs, opp)!.b] : [opp]) : [opp];
  return (await db().prepare(`SELECT ign FROM entries WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all<{ ign: string }>()).results.map((r) => lc(r.ign));
}

/** Admins can look at anyone's full team. */
export async function viewTeam(ctx: Ctx, name: string) {
  if (!(ctx.ev ? ctx.host : ctx.me?.is_admin || ctx.host)) return null;
  const p = await db().prepare('SELECT * FROM room_players WHERE room_id = ? AND name_lc = ?').bind(ctx.room.id, lc(name)).first<Player>();
  if (!p) return null;
  const [q] = await withEventTeams(ctx.room, [p], ctx.ev);
  return q ? cardData(JSON.parse(q.team_json), false) : null;
}

export const recentRooms = () => db().prepare(`SELECT r.slug, r.name, r.mode, r.created_at, (SELECT COUNT(*) FROM room_players p WHERE p.room_id = r.id) AS players
  FROM rooms r WHERE r.event_id IS NULL AND r.created_at > datetime('now', '-14 days') ORDER BY r.created_at DESC LIMIT 30`).all<{ slug: string; name: string; mode: string; created_at: string; players: number }>().then((r) => r.results);
