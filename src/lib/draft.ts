// Draft League draft room: pure logic (no Worker code), tested in test/draft.test.ts.
// The whole draft is one JSON document (DraftState) saved in league_drafts with a version number.
// Phase 2 is admin-only: an admin enters every pick. Phase 3 lets coaches pick for themselves; the server clock below is the groundwork.
import { checkRoster, type LeagueConfig } from './league.ts';

export type DTeam = { id: string; name: string; coach: string };
export type BoardTier = { tier: string; mons: string[] };
export type Pick = { n: number; team: string; mon: string; tier: string; points: number; at: string; by: string; override: boolean };
export type Suggestion = { id: string; pick: number; mon: string; note: string; by: string; at: string; status: 'open' | 'applied' | 'dismissed' };
export type DraftState = {
  status: 'setup' | 'live' | 'done';
  teams: DTeam[];
  board: BoardTier[];
  picks: Pick[];
  roundOrders: string[][];        // team ids per round, fixed when the draft starts
  suggestions: Suggestion[];
  clock: { deadline: string | null; seconds: number }; // deadline of the pick now on the clock (server time); nothing auto-picks yet
};

export const MAX_TEAMS = 16;
/** One color per team, by its place in the team list (draft room board, league home). */
export const TEAM_COLORS = ['#e06b8b', '#5b8def', '#e0a23b', '#4fb38a', '#9b6be0', '#e0703b', '#3bb5c9', '#8a8f2e', '#c95b5b', '#5bc98f', '#c9a95b', '#7a7ae0', '#e05bb8', '#5b9ec9', '#a0c95b', '#c97a5b'];
export const teamColor = (s: { teams: { id: string }[] }, id: string) => TEAM_COLORS[Math.max(0, s.teams.findIndex((t) => t.id === id)) % TEAM_COLORS.length];
export const monKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const cleanMon = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 40);
const cleanName = (s: string, n: number) => s.replace(/\s+/g, ' ').trim().slice(0, n);

/** Tier list file from src/data/league/s1-tiers.json: { tiers: [{ name, points, mons }] } */
export type TierFile = { tiers: { name: string; points: number | null; mons: string[] }[] };

/** A league's board: Season 1's list when the league's tiers are Season 1's, otherwise empty tiers to fill in. */
export function defaultBoard(cfg: LeagueConfig, file: TierFile): BoardTier[] {
  const byName = new Map(file.tiers.map((t) => [t.name, t]));
  const same = cfg.tiers.length > 0 && cfg.tiers.every((t) => byName.has(t.name));
  return cfg.tiers.map((t) => ({ tier: t.name, mons: same ? [...new Set(byName.get(t.name)!.mons.map(cleanMon).filter((m) => m && m !== '-'))] : [] }));
}

/** "Tier 1: Amoonguss, Incineroar" per line. Unknown tiers and repeats are reported, never silently kept. */
export function parseBoard(text: string, cfg: LeagueConfig): { board: BoardTier[]; errors: string[] } {
  const errors: string[] = [], seen = new Map<string, string>();
  const names = new Set(cfg.tiers.map((t) => t.name));
  const got = new Map<string, string[]>();
  for (const raw of text.split('\n').slice(0, 100)) {
    const line = raw.trim(); if (!line) continue;
    const i = line.indexOf(':'); const tier = i < 0 ? '' : line.slice(0, i).trim();
    if (!names.has(tier)) { errors.push(`"${line.slice(0, 30)}": no tier called "${tier || '?'}" in this league's settings.`); continue; }
    const list = got.get(tier) ?? [];
    for (const m of line.slice(i + 1).split(',').map(cleanMon).filter((x) => x && x !== '-').slice(0, 1500)) {
      const k = monKey(m);
      if (seen.has(k)) { errors.push(`${m} is listed twice (${seen.get(k)} and ${tier}); kept the first.`); continue; }
      seen.set(k, tier); list.push(m);
    }
    got.set(tier, list);
  }
  return { board: cfg.tiers.map((t) => ({ tier: t.name, mons: got.get(t.name) ?? [] })), errors };
}
export const boardText = (b: BoardTier[]) => b.map((t) => `${t.tier}: ${t.mons.join(', ')}`).join('\n');

export function emptyDraft(cfg: LeagueConfig, file: TierFile): DraftState {
  return { status: 'setup', teams: [], board: defaultBoard(cfg, file), picks: [], roundOrders: [], suggestions: [], clock: { deadline: null, seconds: 0 } };
}

/** Make a stored draft safe to use (server-side caps on everything an admin can post). */
export function normalizeDraft(raw: unknown, cfg: LeagueConfig, file: TierFile): DraftState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<DraftState>;
  const d = emptyDraft(cfg, file);
  const teams = (Array.isArray(r.teams) ? r.teams : []).slice(0, MAX_TEAMS).map((t) => ({ id: String(t?.id ?? '').slice(0, 20), name: cleanName(String(t?.name ?? ''), 40), coach: cleanName(String(t?.coach ?? ''), 40) })).filter((t) => t.id && t.name);
  return {
    status: r.status === 'live' || r.status === 'done' ? r.status : 'setup',
    teams, board: Array.isArray(r.board) && r.board.length ? cfg.tiers.map((t) => ({ tier: t.name, mons: ((r.board as BoardTier[]).find((b) => b.tier === t.name)?.mons ?? []).slice(0, 1500).map((m) => cleanMon(String(m))).filter(Boolean) })) : d.board,
    picks: (Array.isArray(r.picks) ? r.picks : []).slice(0, MAX_TEAMS * 30) as Pick[],
    roundOrders: (Array.isArray(r.roundOrders) ? r.roundOrders : []).slice(0, 30) as string[][],
    suggestions: (Array.isArray(r.suggestions) ? r.suggestions : []).slice(-100) as Suggestion[],
    clock: { deadline: typeof r.clock?.deadline === 'string' ? r.clock.deadline : null, seconds: Math.max(0, Math.floor(Number(r.clock?.seconds) || 0)) },
  };
}

// ── Order and clock ───────────────────────────────────────────
/** Team order for every round: snake reverses odd rounds, linear repeats, random reshuffles each round. */
export function buildOrder(cfg: LeagueConfig, teamIds: string[], rand: () => number = Math.random): string[][] {
  const out: string[][] = [];
  for (let r = 0; r < cfg.draft.teamSize; r++) {
    if (cfg.draft.order === 'linear') out.push([...teamIds]);
    else if (cfg.draft.order === 'random') { const a = [...teamIds]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } out.push(a); }
    else out.push(r % 2 ? [...teamIds].reverse() : [...teamIds]);
  }
  return out;
}
export const totalPicks = (s: DraftState, cfg: LeagueConfig) => s.teams.length * cfg.draft.teamSize;
/** Who is on the clock for pick index n (0-based), or null when the draft is over. */
export function slotAt(s: DraftState, n: number): { round: number; team: string; inRound: number } | null {
  const per = s.teams.length; if (!per || n < 0) return null;
  const round = Math.floor(n / per); const order = s.roundOrders[round];
  return order ? { round: round + 1, team: order[n % per], inRound: (n % per) + 1 } : null;
}
export const clockSeconds = (cfg: LeagueConfig, round: number) => cfg.draft.pickSeconds[round <= 1 ? 0 : 1];
function withClock(s: DraftState, cfg: LeagueConfig, now: Date): DraftState {
  const slot = s.status === 'live' ? slotAt(s, s.picks.length) : null;
  const seconds = slot ? clockSeconds(cfg, slot.round) : 0;
  return { ...s, clock: { seconds, deadline: slot && seconds ? new Date(now.getTime() + seconds * 1000).toISOString() : null } };
}
/** Seconds left on the current pick (negative = overdue); null when there is no clock. Phase 3 acts on this; phase 2 only shows it. */
export const secondsLeft = (s: DraftState, now: Date) => (s.status === 'live' && s.clock.deadline ? Math.round((Date.parse(s.clock.deadline) - now.getTime()) / 1000) : null);

// ── Lookups ───────────────────────────────────────────────────
export function findMon(s: DraftState, cfg: LeagueConfig, mon: string): { mon: string; tier: string; points: number } | null {
  const k = monKey(mon);
  for (const t of s.board) { const m = t.mons.find((x) => monKey(x) === k); if (m) return { mon: m, tier: t.tier, points: cfg.tiers.find((x) => x.name === t.tier)?.points ?? 0 }; }
  return null;
}
export const takenBy = (s: DraftState, mon: string) => s.picks.find((p) => monKey(p.mon) === monKey(mon));
export const teamPicks = (s: DraftState, teamId: string) => s.picks.filter((p) => p.team === teamId);
export const pointsUsed = (s: DraftState, teamId: string) => teamPicks(s, teamId).reduce((n, p) => n + p.points, 0);

// ── Actions: each returns the new state or a list of errors ──
export type Result = { ok: true; state: DraftState } | { ok: false; errors: string[] };
const fail = (...errors: string[]): Result => ({ ok: false, errors });

/** Why this team may not take this Pokémon now. `ignorePick` is a pick being replaced; `override` skips the roster rules only. */
export function pickErrors(s: DraftState, cfg: LeagueConfig, teamId: string, mon: string, o: { override?: boolean; ignorePick?: number } = {}): string[] {
  if (cfg.draft.style === 'auction') return ['Auction drafts are not built yet.'];
  const f = findMon(s, cfg, mon);
  if (!f) return [`${mon || 'That Pokémon'} is not on the board.`];
  const t = takenBy(s, f.mon);
  if (t && t.n !== o.ignorePick) return [`${f.mon} was already taken (pick ${t.n}).`];
  if (o.override) return [];
  const have = teamPicks(s, teamId).filter((p) => p.n !== o.ignorePick).map((p) => ({ tier: p.tier, points: p.points }));
  return checkRoster(cfg, [...have, { tier: f.tier, points: f.points }]);
}

export function startDraft(s: DraftState, cfg: LeagueConfig, now = new Date(), rand?: () => number): Result {
  if (s.status !== 'setup') return fail('The draft has already started.');
  if (cfg.draft.style === 'auction') return fail('Auction drafts are not built yet.');
  if (s.teams.length < 2) return fail('Add at least 2 teams first.');
  if (!s.board.some((t) => t.mons.length)) return fail('The board is empty: load a tier list first.');
  return { ok: true, state: withClock({ ...s, status: 'live', picks: [], suggestions: [], roundOrders: buildOrder(cfg, s.teams.map((t) => t.id), rand) }, cfg, now) };
}
export function makePick(s: DraftState, cfg: LeagueConfig, mon: string, by: string, o: { override?: boolean } = {}, now = new Date()): Result {
  if (s.status !== 'live') return fail('The draft is not running.');
  const slot = slotAt(s, s.picks.length); if (!slot) return fail('Every pick has been made.');
  const errs = pickErrors(s, cfg, slot.team, mon, o); if (errs.length) return { ok: false, errors: errs };
  const f = findMon(s, cfg, mon)!;
  const picks = [...s.picks, { n: s.picks.length + 1, team: slot.team, mon: f.mon, tier: f.tier, points: f.points, at: now.toISOString(), by, override: !!o.override }];
  const done = picks.length >= totalPicks(s, cfg);
  return { ok: true, state: withClock({ ...s, picks, status: done ? 'done' : 'live' }, cfg, now) };
}
export function undoPick(s: DraftState, cfg: LeagueConfig, now = new Date()): Result {
  if (!s.picks.length) return fail('Nothing to undo.');
  const last = s.picks[s.picks.length - 1];
  const suggestions = s.suggestions.map((x) => (x.pick === last.n && x.status === 'open' ? { ...x, status: 'dismissed' as const } : x));
  return { ok: true, state: withClock({ ...s, picks: s.picks.slice(0, -1), status: 'live', suggestions }, cfg, now) };
}
/** An admin proposes swapping the Pokémon in an earlier pick. It is checked now and again when applied. */
export function suggestChange(s: DraftState, cfg: LeagueConfig, pickN: number, mon: string, note: string, by: string, id: string, now = new Date()): Result {
  const p = s.picks.find((x) => x.n === pickN); if (!p) return fail('No such pick.');
  const errs = pickErrors(s, cfg, p.team, mon, { ignorePick: p.n }); if (errs.length) return { ok: false, errors: errs };
  const f = findMon(s, cfg, mon)!;
  if (monKey(f.mon) === monKey(p.mon)) return fail('That is already the pick.');
  return { ok: true, state: { ...s, suggestions: [...s.suggestions, { id, pick: p.n, mon: f.mon, note: cleanName(note, 200), by, at: now.toISOString(), status: 'open' as const }].slice(-100) } };
}
export function resolveSuggestion(s: DraftState, cfg: LeagueConfig, id: string, apply: boolean): Result {
  const x = s.suggestions.find((y) => y.id === id && y.status === 'open'); if (!x) return fail('That suggestion is closed.');
  if (!apply) return { ok: true, state: { ...s, suggestions: s.suggestions.map((y) => (y.id === id ? { ...y, status: 'dismissed' as const } : y)) } };
  const p = s.picks.find((q) => q.n === x.pick); if (!p) return fail('That pick no longer exists.');
  const errs = pickErrors(s, cfg, p.team, x.mon, { ignorePick: p.n }); if (errs.length) return { ok: false, errors: errs };
  const f = findMon(s, cfg, x.mon)!;
  return { ok: true, state: { ...s, picks: s.picks.map((q) => (q.n === p.n ? { ...q, mon: f.mon, tier: f.tier, points: f.points } : q)), suggestions: s.suggestions.map((y) => (y.id === id ? { ...y, status: 'applied' as const } : y)) } };
}

// ── Setup edits (teams and board) ────────────────────────────
export function addTeam(s: DraftState, name: string, coach: string, id: string): Result {
  if (s.status !== 'setup') return fail('Teams can only change before the draft starts.');
  const n = cleanName(name, 40); if (!n) return fail('Give the team a name.');
  if (s.teams.length >= MAX_TEAMS) return fail(`At most ${MAX_TEAMS} teams.`);
  if (s.teams.some((t) => t.name.toLowerCase() === n.toLowerCase())) return fail('That team name is taken.');
  return { ok: true, state: { ...s, teams: [...s.teams, { id, name: n, coach: cleanName(coach, 40) }] } };
}
export function removeTeam(s: DraftState, id: string): Result {
  if (s.status !== 'setup') return fail('Teams can only change before the draft starts.');
  return { ok: true, state: { ...s, teams: s.teams.filter((t) => t.id !== id) } };
}
/** Rename a team or change its coach at any time (picks refer to the id, so nothing breaks). */
export function renameTeam(s: DraftState, id: string, name: string, coach: string): Result {
  const n = cleanName(name, 40); if (!n) return fail('Give the team a name.');
  if (s.teams.some((t) => t.id !== id && t.name.toLowerCase() === n.toLowerCase())) return fail('That team name is taken.');
  return { ok: true, state: { ...s, teams: s.teams.map((t) => (t.id === id ? { ...t, name: n, coach: cleanName(coach, 40) } : t)) } };
}
/** Replace the board. While live, a Pokémon that has been picked must stay on it. */
export function setBoard(s: DraftState, cfg: LeagueConfig, text: string): Result {
  const { board } = parseBoard(text, cfg);
  const next = { ...s, board };
  const lost = s.picks.filter((p) => findMon(next, cfg, p.mon)?.tier !== p.tier).map((p) => p.mon);
  if (lost.length) return fail(`These picks would leave their tier: ${lost.slice(0, 5).join(', ')}. Undo them first.`);
  return { ok: true, state: next };
}
export function resetDraft(s: DraftState): DraftState {
  return { ...s, status: 'setup', picks: [], roundOrders: [], suggestions: [], clock: { deadline: null, seconds: 0 } };
}
