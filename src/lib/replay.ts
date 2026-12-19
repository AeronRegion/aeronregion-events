// Battle replays sent by the server mod (Grant, 19 DEC 2026: record every battle, keep forever, Showdown-style replay).
// Pure logic: upload checks, cleaning the Showdown log for the replay player, and Showdown paste text for each team.
// The upload format is a contract with the Minecraft mod: don't change field names.

export type Stats = { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
export type ReplayMon = {
  species: string; form?: string; level?: number; nature?: string; ability?: string; item?: string; moves: string[];
  evs?: Partial<Stats>; ivs?: Partial<Stats>; tera?: string; shiny?: boolean; gender?: string;
};
export type ReplayPlayer = { uuid?: string; name: string; side?: string; team: ReplayMon[] };
export type Replay = {
  id: string; format: string; startedAt: string | null; endedAt: string | null;
  players: ReplayPlayer[]; winner: string | null; result: string; log: string[];
  event?: string | null; match?: string | null; // optional: the event slug and bracket match id (from /api/replays/pairing)
};

export const MAX_BYTES = 2_000_000;
/** Lines never stored or shown: private choices and raw HTML the Showdown player would render. */
export const DROP_LINE = /^\|(request|sideupdate|error|raw|html|uhtml|uhtmlchange)\|/;
export const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const;
const STAT_LABEL: Record<string, string> = { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' };

const s = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' ? String(v).slice(0, max) : '');
const iso = (v: unknown) => { if (typeof v === 'number' && Number.isFinite(v)) return new Date(v < 1e12 ? v * 1000 : v).toISOString(); if (typeof v !== 'string' || !v) return null; const t = Date.parse(v); return Number.isFinite(t) ? new Date(t).toISOString() : null; };
const statBlock = (v: unknown, max: number): Partial<Stats> | undefined => {
  if (!v || typeof v !== 'object') return undefined;
  const o: Partial<Stats> = {};
  for (const k of STAT_KEYS) { const n = Number((v as Record<string, unknown>)[k]); if (Number.isFinite(n)) o[k] = Math.max(0, Math.min(max, Math.round(n))); }
  return o;
};

/** Ids that are safe in a URL path (the mod sends a UUID or similar). */
export const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{5,79}$/;

/** Checks an upload from the mod. Returns the cleaned replay or a reason for a 400. */
export function validateReplay(body: unknown): { ok: true; replay: Replay } | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'Body must be a JSON object' };
  const b = body as Record<string, unknown>;
  const id = s(b.id, 80);
  if (!ID_RE.test(id)) return { ok: false, error: 'id must be 6-80 letters, digits, - or _' };
  if (!Array.isArray(b.players) || b.players.length < 1 || b.players.length > 4) return { ok: false, error: 'players must be a list of 1-4 players' };
  const players: ReplayPlayer[] = [];
  for (const [i, p] of (b.players as unknown[]).entries()) {
    if (!p || typeof p !== 'object') return { ok: false, error: `players[${i}] must be an object` };
    const q = p as Record<string, unknown>;
    const name = s(q.name, 40);
    if (!name) return { ok: false, error: `players[${i}].name is missing` };
    if (q.team != null && !Array.isArray(q.team)) return { ok: false, error: `players[${i}].team must be a list` };
    const team: ReplayMon[] = [];
    for (const [j, m] of ((q.team as unknown[]) ?? []).slice(0, 12).entries()) {
      if (!m || typeof m !== 'object') return { ok: false, error: `players[${i}].team[${j}] must be an object` };
      const r = m as Record<string, unknown>;
      const species = s(r.species, 60);
      if (!species) return { ok: false, error: `players[${i}].team[${j}].species is missing` };
      if (r.moves != null && !Array.isArray(r.moves)) return { ok: false, error: `players[${i}].team[${j}].moves must be a list` };
      const lv = Number(r.level);
      team.push({
        species, form: s(r.form, 40) || undefined, level: Number.isFinite(lv) ? Math.max(1, Math.min(1000, Math.round(lv))) : undefined,
        nature: s(r.nature, 30) || undefined, ability: s(r.ability, 60) || undefined, item: s(r.item, 60) || undefined,
        moves: ((r.moves as unknown[]) ?? []).map((x) => s(x, 60)).filter(Boolean).slice(0, 8),
        evs: statBlock(r.evs, 255), ivs: statBlock(r.ivs, 31), tera: s(r.tera, 20) || undefined,
        shiny: r.shiny === true, gender: s(r.gender, 10) || undefined,
      });
    }
    players.push({ uuid: s(q.uuid, 40) || undefined, name, side: s(q.side, 4) || `p${i + 1}`, team });
  }
  let log: string[];
  if (typeof b.log === 'string') log = b.log.split(/\r?\n/);
  else if (Array.isArray(b.log)) log = (b.log as unknown[]).map((l) => (typeof l === 'string' ? l : JSON.stringify(l)));
  else if (b.log == null) log = [];
  else return { ok: false, error: 'log must be text or a list of lines' };
  if (log.length > 60_000) return { ok: false, error: 'log has too many lines' };
  log = log.filter((l) => !DROP_LINE.test(l));
  return { ok: true, replay: {
    id, format: s(b.format, 80) || 'Cobblemon battle', startedAt: iso(b.startedAt), endedAt: iso(b.endedAt) ?? iso(b.startedAt),
    players, winner: s(b.winner, 40) || null, result: s(b.result, 200), log: log.map((l) => l.slice(0, 4000)),
    event: /^[a-z0-9-]{1,80}$/i.test(s(b.event, 80)) ? s(b.event, 80).toLowerCase() : null, match: s(b.match, 40) || null,
  } };
}

/** True when the log is Showdown protocol ("|move|p1a: …"), which the Showdown replay player can animate. */
export const isProtocol = (log: string[]) => log.filter((l) => l.startsWith('|')).length >= Math.max(3, log.filter((l) => l.trim()).length * 0.5);

/**
 * The log as a spectator sees it, ready for the Showdown replay player: |split| keeps the public line,
 * private lines (|request|, side updates, >p1 choices) are dropped, and |player| lines are added if the mod left them out.
 */
export function spectatorLog(log: string[], players: ReplayPlayer[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < log.length; i++) {
    const l = log[i];
    if (l.startsWith('|split|')) { out.push(log[i + 2] ?? log[i + 1] ?? ''); i += 2; continue; }
    if (!l.startsWith('|') || DROP_LINE.test(l)) continue;
    out.push(l);
  }
  const sides = new Set(out.filter((l) => l.startsWith('|player|')).map((l) => l.split('|')[2]));
  const add = players.filter((p, i) => !sides.has(p.side || `p${i + 1}`)).map((p, i) => `|player|${p.side || `p${i + 1}`}|${p.name.replace(/\|/g, '')}|`);
  return [...add, ...out].filter((l) => l !== '');
}

/** Text for the plain log download: Showdown lines made readable, other logs as they came. */
export function readableLog(r: Replay, n: Namer = {}): string {
  const head = [`${r.format}: ${r.players.map((p) => p.name).join(' vs. ')}`, r.endedAt ? `Ended ${r.endedAt}` : '', r.winner ? `Winner: ${r.winner}` : '', r.result].filter(Boolean);
  const teams = r.players.map((p) => `== ${p.name} ==\n${teamPaste(p.team, n)}`);
  const body = isProtocol(r.log) ? protocolText(spectatorLog(r.log, r.players)) : r.log.join('\n');
  return `${head.join('\n')}\n\n${teams.join('\n\n')}\n\n== Battle log ==\n${body}\n`;
}

const mon = (who: string) => who.replace(/^p\d[a-d]?: /, '');
const side = (who: string) => (who.match(/^(p\d)/)?.[1] ?? '');
/** Turn-by-turn text from Showdown protocol (moves, switches, damage, faints), like Showdown's own battle log. */
export function protocolText(log: string[]): string {
  const names: Record<string, string> = {};
  const out: string[] = [];
  for (const l of log) {
    const [, cmd, a = '', b = '', c = ''] = l.split('|');
    const who = (x: string) => `${names[side(x)] ? names[side(x)] + "'s " : ''}${mon(x)}`;
    switch (cmd) {
      case 'player': if (b) names[a] = b; break;
      case 'turn': out.push('', `-- Turn ${a} --`); break;
      case 'switch': case 'drag': out.push(`${names[side(a)] ?? side(a)} sent out ${mon(a)} (${b.split(',')[0]})${c ? ` [${c.split(' ')[0]}]` : ''}`); break;
      case 'move': out.push(`${who(a)} used ${b}${c && c !== a ? ` on ${who(c)}` : ''}`); break;
      case '-damage': case '-heal': out.push(`  ${who(a)}: ${b.split(' ')[0]}${l.includes('[from]') ? ` (${l.split('[from] ')[1]?.split('|')[0]})` : ''}`); break;
      case 'faint': out.push(`  ${who(a)} fainted`); break;
      case '-supereffective': out.push('  It\'s super effective!'); break;
      case '-resisted': out.push('  It\'s not very effective...'); break;
      case '-crit': out.push('  A critical hit!'); break;
      case '-miss': out.push(`  ${who(a)}'s attack missed`); break;
      case '-fail': out.push('  But it failed!'); break;
      case '-immune': out.push(`  It doesn't affect ${who(a)}`); break;
      case '-status': out.push(`  ${who(a)} is now ${b}`); break;
      case '-boost': case '-unboost': out.push(`  ${who(a)} ${b} ${cmd === '-boost' ? '+' : '-'}${c}`); break;
      case '-weather': if (a !== 'none' && !l.includes('[upkeep]')) out.push(`  Weather: ${a}`); break;
      case '-fieldstart': out.push(`  ${a.replace(/^move: /, '')} started`); break;
      case '-sidestart': out.push(`  ${b.replace(/^move: /, '')} on ${names[side(a)] ?? a}'s side`); break;
      case '-terastallize': out.push(`  ${who(a)} terastallized into ${b}`); break;
      case '-mega': out.push(`  ${who(a)} mega evolved`); break;
      case '-item': out.push(`  ${who(a)}: ${b}`); break;
      case '-ability': out.push(`  ${who(a)}: ${b}`); break;
      case 'win': out.push('', `${a} won the battle!`); break;
      case 'tie': out.push('', 'The battle ended in a tie.'); break;
    }
  }
  return out.join('\n').trim();
}

// ---- Showdown paste text ----
const words = (v: string) => v.replace(/^[a-z0-9_]+:/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
const title = (v: string) => words(v).replace(/(^|[\s-])([a-z])/g, (_, p, ch) => p + ch.toUpperCase());

export type Namer = { mon?: (s: string) => string | null; item?: (s: string) => string | null; move?: (s: string) => string | null; ability?: (s: string) => string | null };

/** "Garchomp" / "cobblemon:garchomp" + form "alola" -> a display name, using the dex where it knows the name. */
export function monName(m: ReplayMon, n: Namer = {}) {
  const base = words(m.species);
  const form = m.form && !/^(normal|none|default|base)$/i.test(m.form) ? words(m.form) : '';
  const withForm = form ? `${base}-${form}` : base;
  return n.mon?.(withForm) ?? n.mon?.(base) ?? title(withForm).replace(/ /g, '-').replace(/^(.)/, (x) => x.toUpperCase());
}

export function setPaste(m: ReplayMon, n: Namer = {}): string {
  const nm = monName(m, n);
  const g = /^(m|male)$/i.test(m.gender ?? '') ? ' (M)' : /^(f|female)$/i.test(m.gender ?? '') ? ' (F)' : '';
  const item = m.item && !/^(none|air|minecraft:air)$/i.test(m.item) ? ` @ ${n.item?.(words(m.item)) ?? title(m.item)}` : '';
  const out = [`${nm}${g}${item}`];
  if (m.ability) out.push(`Ability: ${n.ability?.(words(m.ability)) ?? title(m.ability)}`);
  if (m.level && m.level !== 100) out.push(`Level: ${m.level}`);
  if (m.shiny) out.push('Shiny: Yes');
  if (m.tera) out.push(`Tera Type: ${title(m.tera)}`);
  const evs = STAT_KEYS.filter((k) => (m.evs?.[k] ?? 0) > 0).map((k) => `${m.evs![k]} ${STAT_LABEL[k]}`);
  if (evs.length) out.push(`EVs: ${evs.join(' / ')}`);
  if (m.nature) out.push(`${title(m.nature)} Nature`);
  const ivs = STAT_KEYS.filter((k) => m.ivs?.[k] != null && m.ivs[k] !== 31).map((k) => `${m.ivs![k]} ${STAT_LABEL[k]}`);
  if (ivs.length) out.push(`IVs: ${ivs.join(' / ')}`);
  for (const mv of m.moves) out.push(`- ${n.move?.(words(mv)) ?? title(mv)}`);
  return out.join('\n');
}

export const teamPaste = (team: ReplayMon[], n: Namer = {}) => team.map((m) => setPaste(m, n)).join('\n\n');

/** Lower-case name used to find a player's battles. */
export const nameKey = (name: string) => name.trim().toLowerCase();

/** Minecraft UUID with or without dashes -> 32 hex chars, else null. */
export const uuidHex = (v: string) => { const h = v.trim().toLowerCase().replace(/-/g, ''); return /^[0-9a-f]{32}$/.test(h) ? h : null; };

type PMatch = { id: string; a: string | null; b: string | null; win?: string };
/** The unplayed bracket match where competitor ca meets cb (either order), or null. Byes and finished matches don't count. */
export const openMatchBetween = (matches: PMatch[], ca: string, cb: string) =>
  ca && cb && ca !== cb ? matches.find((m) => !m.win && m.a && m.b && ((m.a === ca && m.b === cb) || (m.a === cb && m.b === ca))) ?? null : null;

/**
 * Who sees a replay (verifier, 19 DEC 2026, following the 14 DEC sheet rule): battles linked to an event stay hidden
 * until that event is finished, except from the people running it. A linked event that was deleted counts as not
 * finished (only admins and moderators see those). Replays without an event show at once.
 */
export const replayVisible = (linked: boolean, eventStatus: string | null | undefined, runsIt: boolean) => !linked || eventStatus === 'done' || runsIt;

/**
 * The same rule as SQL for lists (r = replays row). Binds: ?2 = viewer's user id ('' when signed out), ?3 = role.
 * The creator/host tests only run for a signed-in viewer, so a signed-out viewer never matches an event with no creator.
 */
export const VISIBLE_SQL = `(r.event_slug IS NULL OR ?3 IN ('admin', 'moderator') OR EXISTS (SELECT 1 FROM events e WHERE e.slug = r.event_slug
  AND (e.status = 'done' OR (?2 != '' AND (e.created_by = ?2 OR EXISTS (SELECT 1 FROM event_hosts h WHERE h.event_id = e.id AND h.user_id = ?2))))))`;

/** The log as a JS string literal that is safe inside <script> (no "</script", "<!--" or line separators). */
export const scriptString = (text: string) => JSON.stringify(text).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/** A simple fixed-window counter per key (per Worker instance). */
export class RateLimit {
  private hits = new Map<string, { n: number; t: number }>();
  private max: number; private windowMs: number;
  constructor(max: number, windowMs: number) { this.max = max; this.windowMs = windowMs; }
  take(key: string, now = Date.now()) {
    const h = this.hits.get(key);
    if (!h || now - h.t >= this.windowMs) { if (this.hits.size > 5000) this.hits.clear(); this.hits.set(key, { n: 1, t: now }); return true; }
    return ++h.n <= this.max;
  }
}
