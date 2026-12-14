// Draft League templates and settings. Pure data + helpers (no Worker code), tested in test/league.test.ts.
// A league stores one LeagueConfig (events.league_json); a template is just a starting LeagueConfig.

export type DraftStyle = 'points' | 'cap' | 'slots' | 'auction' | 'free';
export type DraftOrder = 'snake' | 'linear' | 'random';
export type Fallback = 'queue' | 'wheel' | 'skip';
export type BattleStyle = 'singles' | 'doubles' | 'vgc';

export type Draft = {
  style: DraftStyle;
  order: DraftOrder;             // random = a new random order every round
  teamSize: number;              // exact roster size; with teamMin set it is the maximum
  teamMin: number | null;        // lowest roster size when a coach may stop early (null = exactly teamSize)
  budget: number | null;         // points or auction money (null = no budget)
  pickSeconds: [number, number]; // clock for round 1 / every later round (0 = no clock)
  fallback: Fallback;            // what happens when the clock runs out (after the coach's saved queue)
  evolutionLine: boolean;        // drafting a Pokémon takes its whole evolution line
  graceHours: number;            // unlimited free agency right after the draft
  prepDays: number;              // days between the draft and week 1
};
/** A cap: at most `max` Pokémon from these tiers together ("4 from S/A/B"). */
export type Cap = { tiers: string[]; max: number };
/** A slot: exactly `count` Pokémon from this tier ("3 OU"). */
export type Slot = { tier: string; count: number };
export type Tier = { name: string; points: number | null };

export type Transactions = {
  freeAgentsSeason: number | null;  // total pickups per season (null = no season total)
  freeAgentsWeek: number | null;    // pickups per week (null = no weekly limit)
  stacking: boolean;                // do unused weekly pickups carry over?
  tradesSeason: number | null;      // null = unlimited
  tradesUntilWeek: number | null;   // last week trades are allowed (null = all season)
  tradeTierRange: number | null;    // may only swap Pokémon this many tiers apart (null = any)
  holdDays: number;                 // a Pokémon you just got can't play for this long
  noRepeat: boolean;               // can't re-sign a Pokémon you dropped / trade one back
  approval: 'commissioner' | 'automatic';
};
export type Season = {
  // weeks: null = worked out from the teams (Grant, 14 DEC 2026: "the end of the draft works itself out"): every team plays every other once
  // changes: mid-season battles-per-week changes, each from a week on (Grant, 14 DEC 2026: hosts change things mid season)
  weeks: number | null; battlesPerWeek: number; changes: { fromWeek: number; battlesPerWeek: number }[]; battle: BattleStyle; bring: number; pick: number;
  bestOf: 1 | 3; mega: 'allowed' | 'only' | 'banned'; playoffTeams: number; divisions: number;
};
export type LeagueConfig = {
  template: string;
  draft: Draft;
  tiers: Tier[];                    // tier names (and point costs for points drafts); the Pokémon in each come from the board
  caps: Cap[];
  slots: Slot[];
  transactions: Transactions;
  season: Season;
  notes: string;                    // free text shown under the rules
};

const T = (names: string[], pts: number[] | null = null): Tier[] => names.map((name, i) => ({ name, points: pts ? pts[i] : null }));
const base = (): LeagueConfig => ({
  template: 'blank',
  draft: { style: 'free', order: 'snake', teamSize: 10, teamMin: null, budget: null, pickSeconds: [240, 240], fallback: 'skip', evolutionLine: true, graceHours: 24, prepDays: 7 },
  tiers: [], caps: [], slots: [],
  transactions: { freeAgentsSeason: null, freeAgentsWeek: 1, stacking: false, tradesSeason: null, tradesUntilWeek: null, tradeTierRange: null, holdDays: 0, noRepeat: true, approval: 'commissioner' },
  season: { weeks: null, battlesPerWeek: 2, changes: [], battle: 'doubles', bring: 6, pick: 4, bestOf: 1, mega: 'allowed', playoffTeams: 4, divisions: 1 },
  notes: '',
});
const make = (o: { draft?: Partial<Draft>; tiers?: Tier[]; caps?: Cap[]; slots?: Slot[]; transactions?: Partial<Transactions>; season?: Partial<Season>; notes?: string; template: string }): LeagueConfig => {
  const b = base();
  return { template: o.template, draft: { ...b.draft, ...o.draft }, tiers: o.tiers ?? [], caps: o.caps ?? [], slots: o.slots ?? [], transactions: { ...b.transactions, ...o.transactions }, season: { ...b.season, ...o.season }, notes: o.notes ?? '' };
};
const S1_TIERS: Tier[] = [{ name: 'Ultra', points: 25 }, ...Array.from({ length: 15 }, (_, i) => ({ name: `Tier ${i + 1}`, points: 19 - i })), { name: 'Fill Ins', points: 1 }];

export type Template = { id: string; label: string; source: string; blurb: string; config: () => LeagueConfig };
export const TEMPLATES: Template[] = [
  { id: 's1', label: 'Aeron Region Season 1 (points)', source: 'Aeron Region', blurb: '10 Pokémon on 110 points, 16 tiers, randomized snake. 6 free agent signings, trades until week 6, commissioner approves.',
    config: () => make({ template: 's1', tiers: S1_TIERS,
      draft: { style: 'points', order: 'snake', teamSize: 10, budget: 110, pickSeconds: [420, 240], fallback: 'wheel', evolutionLine: true, graceHours: 24, prepDays: 7 },
      transactions: { freeAgentsSeason: 6, freeAgentsWeek: null, tradesUntilWeek: 6, tradeTierRange: 1, noRepeat: true },
      season: { battlesPerWeek: 2, battle: 'doubles', bring: 6, pick: 4, playoffTeams: 4 },
      notes: 'Points left after the draft can be spent on free agents, but a team can never go over 120 points. Pokémon from the fill-in wheel get no refund when dropped.' }) },
  { id: 's2', label: 'Aeron Region Season 2 (no points, cap)', source: 'Aeron Region', blurb: 'Tiers S to D with a cap of 4 from S/A/B combined, the rest unlimited. 2 battles a week, 1 free agent a week that does not stack.',
    config: () => make({ template: 's2', tiers: T(['S', 'A', 'B', 'C', 'D']), caps: [{ tiers: ['S', 'A', 'B'], max: 4 }],
      draft: { style: 'cap', order: 'snake', teamSize: 10, pickSeconds: [240, 240], fallback: 'queue' },
      transactions: { freeAgentsWeek: 1, stacking: false, tradesSeason: null, holdDays: 7, tradeTierRange: null },
      season: { battlesPerWeek: 2, bring: 6, pick: 4, mega: 'only' },
      notes: 'A Pokémon you trade for is held for a week before it can play.' }) },
  { id: 'smogon-points', label: 'Smogon standard (points)', source: 'Smogon', blurb: 'The common Smogon format: about 100 points, 9 to 11 Pokémon, snake draft. A coach may stop early and keep points unspent.',
    config: () => make({ template: 'smogon-points', tiers: T(['Tier 1', 'Tier 2', 'Tier 3', 'Tier 4', 'Tier 5', 'Tier 6'], [20, 16, 12, 8, 4, 1]),
      draft: { style: 'points', order: 'snake', teamSize: 11, teamMin: 9, budget: 100, pickSeconds: [180, 180], fallback: 'skip', evolutionLine: false, graceHours: 24 },
      transactions: { freeAgentsSeason: null, freeAgentsWeek: null, tradesSeason: null, noRepeat: true },
      season: { weeks: 8, battlesPerWeek: 1, battle: 'singles', bring: 6, pick: 6, bestOf: 1, mega: 'allowed', playoffTeams: 8 },
      notes: 'Tier point costs here are placeholders: set the cost of each tier before the draft. Free agency swaps one Pokémon for another and may never push a team over its budget.' }) },
  { id: 'smogon-tiers', label: 'Smogon tier slots (3 OU / 3 UU / 3 RU / 3 NU)', source: 'Smogon', blurb: 'The older tier format: three Pokémon from each of OU, UU, RU and NU-or-lower for a team of 12. No points.',
    config: () => make({ template: 'smogon-tiers', tiers: T(['OU', 'UU', 'RU', 'NU']), slots: [{ tier: 'OU', count: 3 }, { tier: 'UU', count: 3 }, { tier: 'RU', count: 3 }, { tier: 'NU', count: 3 }],
      draft: { style: 'slots', order: 'snake', teamSize: 12, pickSeconds: [180, 180], fallback: 'skip', evolutionLine: false },
      transactions: { freeAgentsSeason: 3, freeAgentsWeek: null, tradesSeason: null },
      season: { weeks: 8, battlesPerWeek: 1, battle: 'singles', bring: 6, pick: 6, mega: 'allowed', playoffTeams: 8 },
      notes: 'Every team keeps the same tier mix after each free agent move or trade.' }) },
  { id: 'tier-slot-mix', label: 'Tier mix (1 S, 1 A, 3 B, 4 C)', source: 'Community leagues', blurb: 'A fixed mix of 9 picks across S, A, B and C, drafted in any order (a coach can take a C in round 1).',
    config: () => make({ template: 'tier-slot-mix', tiers: T(['S', 'A', 'B', 'C']), slots: [{ tier: 'S', count: 1 }, { tier: 'A', count: 1 }, { tier: 'B', count: 3 }, { tier: 'C', count: 4 }],
      draft: { style: 'slots', order: 'snake', teamSize: 9, pickSeconds: [240, 180], fallback: 'queue' },
      transactions: { freeAgentsSeason: 3, freeAgentsWeek: null, tradesSeason: null, tradesUntilWeek: 5 },
      notes: 'Tier slots can be filled in any order.' }) },
  { id: 'auction', label: 'Auction (budget bidding)', source: 'Smogon team tours', blurb: 'Coaches bid from a shared budget (110k, at least 11 Pokémon). The clock is per nomination.',
    config: () => make({ template: 'auction', draft: { style: 'auction', order: 'snake', teamSize: 14, teamMin: 11, budget: 110000, pickSeconds: [60, 60], fallback: 'skip', evolutionLine: false },
      transactions: { freeAgentsSeason: null, freeAgentsWeek: 1, tradesSeason: null }, season: { weeks: 8, battlesPerWeek: 1, battle: 'singles', bring: 6, pick: 6, playoffTeams: 8 },
      notes: 'The order decides who nominates next, not who picks first. Budget is spent only on winning bids.' }) },
  { id: 'vgc-draft', label: 'VGC doubles draft', source: 'Community leagues', blurb: 'A Doubles draft with a regulation ban list: bring 6, pick 4, best of 3.',
    config: () => make({ template: 'vgc-draft', draft: { style: 'free', order: 'snake', teamSize: 10, pickSeconds: [180, 180], fallback: 'queue' },
      transactions: { freeAgentsSeason: 5, freeAgentsWeek: null, tradesSeason: 5, tradesUntilWeek: 5 }, season: { weeks: 6, battlesPerWeek: 1, battle: 'vgc', bring: 6, pick: 4, bestOf: 3, mega: 'allowed', playoffTeams: 4 },
      notes: 'Pick a VGC regulation for the ban list. Free agents and trades start the week after they happen.' }) },
  { id: 'blank', label: 'Start from scratch', source: '', blurb: 'Free draft with no tiers: build every rule yourself.', config: () => make({ template: 'blank' }) },
];
export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id);
export const defaultLeague = (id = 's2') => (templateById(id) ?? templateById('s2')!).config();

const int = (v: unknown, lo: number, hi: number, d: number) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const nint = (v: unknown, lo: number, hi: number, d: number | null) => (v === null || v === undefined || v === '' ? d : int(v, lo, hi, d ?? lo));
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const name = (s: unknown) => String(s ?? '').trim().slice(0, 24);

/** Read whatever is stored (or posted) and return a safe, complete config. Server-side caps live here. */
export function normalizeLeague(raw: unknown): LeagueConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<LeagueConfig>;
  const b = defaultLeague(typeof r.template === 'string' ? r.template : 'blank');
  const d = { ...b.draft, ...(r.draft ?? {}) }, t = { ...b.transactions, ...(r.transactions ?? {}) }, s = { ...b.season, ...(r.season ?? {}) };
  const tiers = (Array.isArray(r.tiers) ? r.tiers : b.tiers).slice(0, 40).map((x) => ({ name: name(x?.name), points: x?.points === null || x?.points === undefined ? null : int(x.points, 0, 1e6, 0) })).filter((x) => x.name);
  const names = new Set(tiers.map((x) => x.name));
  return {
    template: typeof r.template === 'string' && templateById(r.template) ? r.template : 'blank',
    draft: {
      style: oneOf(d.style, ['points', 'cap', 'slots', 'auction', 'free'], 'free'), order: oneOf(d.order, ['snake', 'linear', 'random'], 'snake'),
      teamSize: int(d.teamSize, 1, 30, 10), teamMin: nint(d.teamMin, 1, 30, null), budget: nint(d.budget, 0, 1e7, null),
      pickSeconds: [int(d.pickSeconds?.[0], 0, 7200, 240), int(d.pickSeconds?.[1], 0, 7200, 240)], fallback: oneOf(d.fallback, ['queue', 'wheel', 'skip'], 'skip'),
      evolutionLine: !!d.evolutionLine, graceHours: int(d.graceHours, 0, 168, 24), prepDays: int(d.prepDays, 0, 60, 7),
    },
    tiers,
    caps: (Array.isArray(r.caps) ? r.caps : b.caps).slice(0, 10).map((c) => ({ tiers: (c?.tiers ?? []).map(name).filter((x) => names.has(x)), max: int(c?.max, 0, 30, 0) })).filter((c) => c.tiers.length),
    slots: (Array.isArray(r.slots) ? r.slots : b.slots).slice(0, 40).map((c) => ({ tier: name(c?.tier), count: int(c?.count, 0, 30, 0) })).filter((c) => names.has(c.tier) && c.count > 0),
    transactions: {
      freeAgentsSeason: nint(t.freeAgentsSeason, 0, 99, null), freeAgentsWeek: nint(t.freeAgentsWeek, 0, 20, null), stacking: !!t.stacking, tradesSeason: nint(t.tradesSeason, 0, 99, null),
      tradesUntilWeek: nint(t.tradesUntilWeek, 1, 30, null), tradeTierRange: nint(t.tradeTierRange, 0, 40, null), holdDays: int(t.holdDays, 0, 30, 0), noRepeat: !!t.noRepeat,
      approval: oneOf(t.approval, ['commissioner', 'automatic'], 'commissioner'),
    },
    season: {
      weeks: nint(s.weeks, 1, 52, null), battlesPerWeek: int(s.battlesPerWeek, 1, 7, 2),
      changes: (Array.isArray(s.changes) ? s.changes : []).map((x: any) => ({ fromWeek: int(x?.fromWeek, 2, 52, 2), battlesPerWeek: int(x?.battlesPerWeek, 1, 7, 2) })).sort((a: any, b: any) => a.fromWeek - b.fromWeek).filter((x: any, i: number, a: any[]) => i === a.length - 1 || a[i + 1].fromWeek !== x.fromWeek).slice(0, 20), battle: oneOf(s.battle, ['singles', 'doubles', 'vgc'], 'doubles'),
      bring: int(s.bring, 1, 6, 6), pick: Math.min(int(s.pick, 1, 6, 4), int(s.bring, 1, 6, 6)), bestOf: s.bestOf === 3 ? 3 : 1,
      mega: oneOf(s.mega, ['allowed', 'only', 'banned'], 'allowed'), playoffTeams: int(s.playoffTeams, 0, 32, 4), divisions: int(s.divisions, 1, 8, 1),
    },
    notes: String(r.notes ?? '').slice(0, 2000),
  };
}

export const mins = (s: number) => (s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s / 60}`) + ' min';
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Plain-language rule lines for the league page: [label, value]. */
export function describeLeague(c: LeagueConfig): [string, string][] {
  const d = c.draft, t = c.transactions, s = c.season;
  const style = { points: `Points: ${d.budget ?? '?'} to spend, each Pokémon costs its tier's points`, cap: 'Tiers with a cap on the top picks', slots: 'Fixed number of Pokémon from each tier', auction: `Auction: ${d.budget?.toLocaleString('en-US') ?? '?'} to bid`, free: 'Free draft, no tiers' }[d.style];
  const out: [string, string][] = [
    ['Draft', style],
    ['Order', { snake: 'Snake (the order reverses every round)', linear: 'Same order every round', random: 'New random order every round' }[d.order]],
    ['Team size', d.teamMin ? `${d.teamMin} to ${d.teamSize} Pokémon` : `${d.teamSize} Pokémon`],
    ['Pick clock', d.pickSeconds[0] === d.pickSeconds[1] ? (d.pickSeconds[0] ? mins(d.pickSeconds[0]) : 'No clock') : `${mins(d.pickSeconds[0])} in round 1, ${mins(d.pickSeconds[1])} after`],
  ];
  if (d.pickSeconds[0] || d.pickSeconds[1]) out.push(['If the clock runs out', { queue: "The coach's saved queue, then the next best allowed Pokémon", wheel: 'A random Pokémon from the fill-in wheel', skip: 'The pick is skipped; the coach picks when back' }[d.fallback]]);
  if (d.evolutionLine) out.push(['Evolution lines', 'Drafting a Pokémon takes its whole evolution line']);
  if (c.caps.length) out.push(['Caps', c.caps.map((x) => `At most ${x.max} from ${x.tiers.join('/')}`).join('; ')]);
  if (c.slots.length) out.push(['Slots', c.slots.map((x) => `${x.count} ${x.tier}`).join(', ')]);
  if (c.tiers.length) out.push(['Tiers', c.tiers.map((x) => (x.points === null ? x.name : `${x.name} (${x.points})`)).join(', ')]);
  const fa = [t.freeAgentsSeason !== null ? `${plural(t.freeAgentsSeason, 'signing')} a season` : '', t.freeAgentsWeek !== null ? `${plural(t.freeAgentsWeek, 'signing')} a week${t.stacking ? ', unused ones stack' : ", unused ones don't stack"}` : ''].filter(Boolean);
  out.push(['Free agents', (fa.join(', ') || 'No limit') + (d.graceHours ? `; unlimited for ${d.graceHours} hours after the draft` : '')]);
  out.push(['Trades', [t.tradesSeason === null ? 'No limit' : `${plural(t.tradesSeason, 'trade')} a season`, t.tradesUntilWeek ? `until week ${t.tradesUntilWeek}` : '', t.tradeTierRange !== null ? `within ${plural(t.tradeTierRange, 'tier')} of each other` : '', t.holdDays ? `a new Pokémon is held ${plural(t.holdDays, 'day')}` : ''].filter(Boolean).join(', ')]);
  out.push(['Approval', t.approval === 'commissioner' ? 'A commissioner approves every free agent move and trade' : 'Moves that follow the rules go through automatically']);
  out.push(['Season', `${s.weeks === null ? 'Every team plays every other once' : plural(s.weeks, 'week')}, ${plural(s.battlesPerWeek, 'battle')} a week${s.changes.map((x) => ` (${x.battlesPerWeek} from week ${x.fromWeek})`).join('')}${s.divisions > 1 ? `, ${s.divisions} divisions` : ''}${s.playoffTeams ? `, top ${s.playoffTeams} make playoffs` : ''}`]);
  out.push(['Battles', `${{ singles: 'Singles', doubles: 'Doubles', vgc: 'VGC' }[s.battle]}, bring ${s.bring} pick ${s.pick}, best of ${s.bestOf}${s.mega === 'only' ? ', Megas only (no Terastallizing)' : s.mega === 'banned' ? ', no Megas' : ''}`]);
  return out;
}

/** Four short facts for the template picker (Grant, 09 DEC 2026: the descriptions were a text wall). */
export function templateFacts(c: LeagueConfig): { draft: string; team: string; battles: string; season: string } {
  const d = c.draft, s = c.season;
  const draft = d.style === 'points' ? `${d.budget} points` : d.style === 'cap' ? `Tiers, max ${c.caps.map((x) => `${x.max} from ${x.tiers.join('/')}`).join(', ')}`
    : d.style === 'slots' ? c.slots.map((x) => `${x.count} ${x.tier}`).join(' · ') : d.style === 'auction' ? `Auction, ${d.budget !== null && d.budget >= 1000 ? `${d.budget / 1000}k` : d.budget}` : 'Any Pokémon';
  return {
    draft,
    team: d.teamMin ? `${d.teamMin}–${d.teamSize} Pokémon` : `${d.teamSize} Pokémon`,
    battles: `${{ singles: 'Singles', doubles: 'Doubles', vgc: 'VGC' }[s.battle]} ${s.bring === s.pick ? `${s.bring}v${s.bring}` : `bring ${s.bring} pick ${s.pick}`}${s.bestOf === 3 ? ', Bo3' : ''}`,
    season: `${s.weeks === null ? 'Round robin' : `${s.weeks} weeks`}, ${s.battlesPerWeek}/week`,
  };
}

/** What a coach's roster must still satisfy; used by the draft room in the next phase. */
export function checkRoster(c: LeagueConfig, picks: { tier: string; points: number }[]): string[] {
  const errs: string[] = [];
  const d = c.draft;
  if (picks.length > d.teamSize) errs.push(`A roster holds at most ${d.teamSize} Pokémon.`);
  if (d.style === 'points' && d.budget !== null) { const used = picks.reduce((n, p) => n + p.points, 0); if (used > d.budget) errs.push(`That is ${used} points; the limit is ${d.budget}.`); }
  for (const cap of c.caps) { const n = picks.filter((p) => cap.tiers.includes(p.tier)).length; if (n > cap.max) errs.push(`At most ${cap.max} Pokémon from ${cap.tiers.join('/')} (you have ${n}).`); }
  for (const s of c.slots) { const n = picks.filter((p) => p.tier === s.tier).length; if (n > s.count) errs.push(`At most ${s.count} ${s.tier} Pokémon (you have ${n}).`); }
  return errs;
}

/** Battles per week in a given week (1-based), after mid-season changes. */
export const bpwIn = (s: Season, week: number) => s.changes.filter((x) => x.fromWeek <= week).at(-1)?.battlesPerWeek ?? s.battlesPerWeek;
/** Regular-season length: the set number of weeks, or enough weeks for every team to play every other once. */
export function seasonWeeks(s: Season, teams: number): number | null {
  if (s.weeks !== null) return s.weeks;
  if (teams < 2) return null;
  let left = teams - 1, w = 0;
  while (left > 0 && w < 104) { w++; left -= bpwIn(s, w); }
  return w;
}
/** The week a date falls in (1 = the first 7 days from the start), or 0 before the start. */
export const weekAt = (startIso: string | null, at = new Date()) => { if (!startIso) return 0; const d = (at.getTime() - Date.parse(startIso)) / 864e5; return d < 0 ? 0 : Math.floor(d / 7) + 1; };
