// Draft League templates and settings. Pure data + helpers (no Worker code), tested in test/league.test.ts.
// A league stores one LeagueConfig (events.league_json); a template is just a starting LeagueConfig.

// 'tiers' = tiers with a per-team max (and optional combined limits); old 'cap' / 'slots' leagues read as 'tiers' (Grant, 19 DEC 2026: one visual tier builder)
export type DraftStyle = 'points' | 'tiers' | 'auction' | 'free';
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
/** A combined limit: at most `max` Pokémon from these tiers together ("4 from S/A/B"). */
export type Cap = { tiers: string[]; max: number };
/** Old per-tier slot ("3 OU"); read into Tier.max, never stored any more. */
export type Slot = { tier: string; count: number };
/** max = most Pokémon one team may have from this tier (null = no limit). */
export type Tier = { name: string; points: number | null; max: number | null };

export type Transactions = {
  freeAgency: boolean;              // off unless the league wants it (Grant, 19 DEC 2026)
  freeAgentsSeason: number | null;  // total pickups per season (null = no season total)
  freeAgentsWeek: number | null;    // pickups per week (null = no weekly limit)
  stacking: boolean;                // do unused weekly pickups carry over?
  tradesSeason: number | null;      // null = unlimited
  tradesUntilWeek: number | null;   // last week trades are allowed (null = all season)
  tradeTierRange: number | null;    // may only swap Pokémon this many tiers apart (null = any)
  holdDays: number;                 // a Pokémon you just got can't play for this long
  noRepeat: boolean;               // can't re-sign a Pokémon you dropped / trade one back
  approval: 'host' | 'none'; // 'none' = moves that follow the limits just go through (old 'commissioner' reads as 'host')
  midweekLock: boolean;             // no trades between a coach's battles in the same week (Grant, 19 DEC 2026)
};
export type Season = {
  // weeks: null = worked out from the teams (Grant, 14 DEC 2026: "the end of the draft works itself out"): every team plays every other once
  // changes: mid-season battles-per-week changes, each from a week on (Grant, 14 DEC 2026: hosts change things mid season)
  weeks: number | null; battlesPerWeek: number; changes: { fromWeek: number; battlesPerWeek: number }[]; battle: BattleStyle; bring: number; pick: number;
  bestOf: 1 | 3; mega: 'allowed' | 'only' | 'banned'; playoffTeams: number; divisions: number;
  weekBattles: Record<string, number>; // battles in one week only (week number -> battles), set on the week strip; wins over changes
  playoffElim: 'single' | 'double'; playoffBestOf: 1 | 3;
  gimmicks: { mega: boolean; tera: boolean; dynamax: boolean }; // Grant, 19 DEC 2026: switches; replaces `mega` (still read from old leagues)
};
export type LeagueConfig = {
  template: string;
  draft: Draft;
  tiers: Tier[];                    // tier names (and point costs for points drafts); the Pokémon in each come from the board
  caps: Cap[];
  slots: Slot[];
  transactions: Transactions;
  season: Season;
  notes: string;                    // short note shown under the rules; longer rules go in the rules file (files table, /e/<slug>/rules)
};

const T = (names: string[], pts: number[] | null = null, max: (number | null)[] | null = null): Tier[] => names.map((name, i) => ({ name, points: pts ? pts[i] : null, max: max ? max[i] : null }));
const base = (): LeagueConfig => ({
  template: 'blank',
  draft: { style: 'free', order: 'snake', teamSize: 10, teamMin: null, budget: null, pickSeconds: [240, 240], fallback: 'skip', evolutionLine: true, graceHours: 24, prepDays: 7 },
  tiers: [], caps: [], slots: [],
  transactions: { freeAgency: false, freeAgentsSeason: null, freeAgentsWeek: 1, stacking: false, tradesSeason: null, tradesUntilWeek: null, tradeTierRange: null, holdDays: 0, noRepeat: false, approval: 'none', midweekLock: false },
  season: { weeks: null, battlesPerWeek: 2, changes: [], battle: 'doubles', bring: 6, pick: 4, bestOf: 1, mega: 'allowed', playoffTeams: 4, divisions: 1, weekBattles: {}, playoffElim: 'single', playoffBestOf: 1, gimmicks: { mega: true, tera: true, dynamax: false } },
  notes: '',
});
const make = (o: { draft?: Partial<Draft>; tiers?: Tier[]; caps?: Cap[]; slots?: Slot[]; transactions?: Partial<Transactions>; season?: Partial<Season>; notes?: string; template: string }): LeagueConfig => {
  const b = base();
  return { template: o.template, draft: { ...b.draft, ...o.draft }, tiers: o.tiers ?? [], caps: o.caps ?? [], slots: [], transactions: { ...b.transactions, ...o.transactions }, season: { ...b.season, ...o.season }, notes: o.notes ?? '' };
};
const S1_TIERS: Tier[] = [{ name: 'Ultra', points: 25, max: null }, ...Array.from({ length: 15 }, (_, i) => ({ name: `Tier ${i + 1}`, points: 19 - i, max: null })), { name: 'Fill Ins', points: 1, max: null }];

export type Template = { id: string; label: string; source: string; blurb: string; config: () => LeagueConfig };
export const TEMPLATES: Template[] = [
  { id: 's1', label: 'AR Season 1', source: 'Aeron Region', blurb: '110 points, 10 Pokémon, 17 tiers',
    config: () => make({ template: 's1', tiers: S1_TIERS,
      draft: { style: 'points', order: 'snake', teamSize: 10, budget: 110, pickSeconds: [420, 240], fallback: 'wheel', evolutionLine: true, graceHours: 24, prepDays: 7 },
      transactions: { freeAgency: true, freeAgentsSeason: 6, freeAgentsWeek: null, tradesUntilWeek: 6, tradeTierRange: 1, noRepeat: true, approval: 'host' },
      season: { battlesPerWeek: 2, battle: 'doubles', bring: 6, pick: 4, playoffTeams: 4 },
      notes: 'Points left after the draft can be spent on free agents, but a team can never go over 120 points. Pokémon from the fill-in wheel get no refund when dropped.' }) },
  { id: 's2', label: 'AR Season 2', source: 'Aeron Region', blurb: 'Tiers S–D, max 4 from S/A/B',
    config: () => make({ template: 's2', tiers: T(['S', 'A', 'B', 'C', 'D']), caps: [{ tiers: ['S', 'A', 'B'], max: 4 }],
      draft: { style: 'tiers', order: 'snake', teamSize: 10, pickSeconds: [240, 240], fallback: 'queue' },
      transactions: { freeAgency: true, freeAgentsWeek: 1, stacking: false, tradesSeason: null, holdDays: 7, tradeTierRange: null },
      season: { battlesPerWeek: 2, bring: 6, pick: 4, mega: 'only', gimmicks: { mega: true, tera: false, dynamax: false } },
      notes: 'A Pokémon you trade for is held for a week before it can play.' }) },
  { id: 'smogon-points', label: 'Smogon points', source: 'Smogon', blurb: '100 points, 9–11 Pokémon',
    config: () => make({ template: 'smogon-points', tiers: T(['Tier 1', 'Tier 2', 'Tier 3', 'Tier 4', 'Tier 5', 'Tier 6'], [20, 16, 12, 8, 4, 1]),
      draft: { style: 'points', order: 'snake', teamSize: 11, teamMin: 9, budget: 100, pickSeconds: [180, 180], fallback: 'skip', evolutionLine: false, graceHours: 24 },
      transactions: { freeAgency: true, freeAgentsSeason: null, freeAgentsWeek: null, tradesSeason: null, noRepeat: true },
      season: { weeks: 8, battlesPerWeek: 1, battle: 'singles', bring: 6, pick: 6, bestOf: 1, mega: 'allowed', playoffTeams: 8 } }) },
  { id: 'smogon-tiers', label: 'Smogon tiers', source: 'Smogon', blurb: '3 each of OU, UU, RU, NU',
    config: () => make({ template: 'smogon-tiers', tiers: T(['OU', 'UU', 'RU', 'NU'], null, [3, 3, 3, 3]),
      draft: { style: 'tiers', order: 'snake', teamSize: 12, pickSeconds: [180, 180], fallback: 'skip', evolutionLine: false },
      transactions: { freeAgency: true, freeAgentsSeason: 3, freeAgentsWeek: null, tradesSeason: null },
      season: { weeks: 8, battlesPerWeek: 1, battle: 'singles', bring: 6, pick: 6, mega: 'allowed', playoffTeams: 8 } }) },
  { id: 'tier-slot-mix', label: 'Tier mix', source: 'Community', blurb: '1 S, 1 A, 3 B, 4 C',
    config: () => make({ template: 'tier-slot-mix', tiers: T(['S', 'A', 'B', 'C'], null, [1, 1, 3, 4]),
      draft: { style: 'tiers', order: 'snake', teamSize: 9, pickSeconds: [240, 180], fallback: 'queue' },
      transactions: { freeAgency: true, freeAgentsSeason: 3, freeAgentsWeek: null, tradesSeason: null, tradesUntilWeek: 5 } }) },
  { id: 'vgc-draft', label: 'VGC draft', source: 'Community', blurb: 'Any Pokémon, VGC best of 3',
    config: () => make({ template: 'vgc-draft', draft: { style: 'free', order: 'snake', teamSize: 10, pickSeconds: [180, 180], fallback: 'queue' },
      transactions: { freeAgency: true, freeAgentsSeason: 5, freeAgentsWeek: null, tradesSeason: 5, tradesUntilWeek: 5 }, season: { weeks: 6, battlesPerWeek: 1, battle: 'vgc', bring: 6, pick: 4, bestOf: 3, mega: 'allowed', playoffTeams: 4 },
      notes: 'New Pokémon from free agency or trades play from the next week.' }) },
  { id: 'blank', label: 'Blank', source: '', blurb: 'Build it yourself', config: () => make({ template: 'blank' }) },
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
  const d = { ...b.draft, ...(r.draft ?? {}) }, t = { ...b.transactions, ...(r.transactions ?? {}) } as Transactions & { approval: string }, s = { ...b.season, ...(r.season ?? {}) };
  // old slots ("3 OU") become that tier's max
  const oldSlots = new Map((Array.isArray(r.slots) ? r.slots : []).map((x) => [name(x?.tier), int(x?.count, 0, 30, 0)]));
  // an old one-tier cap is that tier's max
  for (const c of Array.isArray(r.caps) ? r.caps : []) if (c?.tiers?.length === 1 && !oldSlots.has(name(c.tiers[0]))) oldSlots.set(name(c.tiers[0]), int(c.max, 0, 30, 0));
  const tiers = (Array.isArray(r.tiers) ? r.tiers : b.tiers).slice(0, 40).map((x) => {
    const n = name(x?.name);
    return { name: n, points: x?.points === null || x?.points === undefined || (x.points as unknown) === '' ? null : int(x.points, 0, 1e6, 0), max: nint(x?.max, 0, 30, oldSlots.get(n) || null) };
  }).filter((x, i, a) => x.name && a.findIndex((y) => y.name === x.name) === i);
  const names = new Set(tiers.map((x) => x.name));
  const wb: Record<string, number> = {};
  for (const [k, v] of Object.entries(s.weekBattles && typeof s.weekBattles === 'object' ? s.weekBattles : {}).slice(0, 60)) { const w = int(k, 1, 52, 0); if (w) wb[w] = int(v, 0, 7, 1); }
  const style = d.style === 'cap' as string || d.style === 'slots' as string ? 'tiers' : d.style;
  return {
    template: typeof r.template === 'string' && (templateById(r.template) || r.template.startsWith('c:')) ? r.template.slice(0, 40) : 'blank',
    draft: {
      style: oneOf(style, ['points', 'tiers', 'auction', 'free'], 'free'), order: oneOf(d.order, ['snake', 'linear', 'random'], 'snake'),
      teamSize: int(d.teamSize, 1, 30, 10), teamMin: nint(d.teamMin, 1, 30, null), budget: nint(d.budget, 0, 1e7, null),
      pickSeconds: [int(d.pickSeconds?.[0], 0, 7200, 240), int(d.pickSeconds?.[1], 0, 7200, 240)], fallback: oneOf(d.fallback, ['queue', 'wheel', 'skip'], 'skip'),
      evolutionLine: !!d.evolutionLine, graceHours: int(d.graceHours, 0, 168, 24), prepDays: int(d.prepDays, 0, 60, 7),
    },
    tiers,
    caps: (Array.isArray(r.caps) ? r.caps : b.caps).slice(0, 10).map((c) => ({ tiers: [...new Set((c?.tiers ?? []).map(name).filter((x) => names.has(x)))], max: int(c?.max, 0, 30, 0) })).filter((c) => c.tiers.length > 1),
    slots: [],
    transactions: {
      freeAgency: typeof r.transactions?.freeAgency === 'boolean' ? r.transactions.freeAgency : r.transactions ? true : b.transactions.freeAgency, // leagues saved before the switch had free agency
      freeAgentsSeason: nint(t.freeAgentsSeason, 0, 99, null), freeAgentsWeek: nint(t.freeAgentsWeek, 0, 20, null), stacking: !!t.stacking, tradesSeason: nint(t.tradesSeason, 0, 99, null),
      tradesUntilWeek: nint(t.tradesUntilWeek, 1, 52, null), tradeTierRange: nint(t.tradeTierRange, 0, 40, null), holdDays: int(t.holdDays, 0, 30, 0), noRepeat: !!t.noRepeat,
      approval: t.approval === 'host' || t.approval === 'commissioner' ? 'host' : 'none', midweekLock: !!t.midweekLock,
    },
    season: {
      weeks: nint(s.weeks, 1, 52, null), battlesPerWeek: int(s.battlesPerWeek, 1, 7, 2),
      changes: (Array.isArray(s.changes) ? s.changes : []).map((x: any) => ({ fromWeek: int(x?.fromWeek, 2, 52, 2), battlesPerWeek: int(x?.battlesPerWeek, 1, 7, 2) })).sort((a: any, b: any) => a.fromWeek - b.fromWeek).filter((x: any, i: number, a: any[]) => i === a.length - 1 || a[i + 1].fromWeek !== x.fromWeek).slice(0, 20), battle: oneOf(s.battle, ['singles', 'doubles', 'vgc'], 'doubles'),
      bring: int(s.bring, 1, 6, 6), pick: Math.min(int(s.pick, 1, 6, 4), int(s.bring, 1, 6, 6)), bestOf: s.bestOf === 3 ? 3 : 1,
      mega: oneOf(s.mega, ['allowed', 'only', 'banned'], 'allowed'), playoffTeams: int(s.playoffTeams, 0, 32, 4), divisions: int(s.divisions, 1, 8, 1),
      weekBattles: wb, playoffElim: s.playoffElim === 'double' ? 'double' : 'single', playoffBestOf: s.playoffBestOf === 3 ? 3 : 1,
      gimmicks: r.season?.gimmicks && typeof r.season.gimmicks === 'object' ? { mega: !!r.season.gimmicks.mega, tera: !!r.season.gimmicks.tera, dynamax: !!r.season.gimmicks.dynamax }
        : { mega: s.mega !== 'banned', tera: s.mega !== 'only', dynamax: false },
    },
    notes: String(r.notes ?? '').slice(0, 2000),
  };
}

export const mins = (s: number) => (s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s / 60}`) + ' min';
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Plain-language rule lines for the league page: [label, value]. Short on purpose (Grant, 19 DEC 2026: too much reading). */
export function describeLeague(c: LeagueConfig): [string, string][] {
  // Only rules that apply: no tier rules in an any-Pokémon draft, no points outside a points draft (Grant, 19 DEC 2026: "conflicting info")
  const d = c.draft, t = c.transactions, s = c.season;
  const tiered = d.style !== 'free' && c.tiers.length > 0;
  const style = { points: `${d.budget ?? '?'} points to spend`, tiers: 'Tiers', auction: `Auction, ${d.budget?.toLocaleString('en-US') ?? '?'} to bid`, free: 'Any Pokémon' }[d.style];
  const out: [string, string][] = [
    ['Draft', `${style}, ${d.teamMin ? `${d.teamMin}–${d.teamSize}` : d.teamSize} Pokémon each, ${{ snake: 'snake order', linear: 'same order every round', random: 'random order every round' }[d.order]}`],
  ];
  const lim = tiered ? c.tiers.filter((x) => x.max !== null).map((x) => `${x.max} ${x.name}`) : [];
  if (tiered && (lim.length || c.caps.length)) out.push(['Limits', [...lim.map((x) => `at most ${x}`), ...c.caps.map((x) => `at most ${x.max} from ${x.tiers.join('/')}`)].join(', ')]);
  if (d.pickSeconds[0] || d.pickSeconds[1]) {
    const clock = d.pickSeconds[0] === d.pickSeconds[1] ? `${mins(d.pickSeconds[0])} a pick` : `${mins(d.pickSeconds[0])} a pick in round 1, ${mins(d.pickSeconds[1])} after`;
    out.push(['Pick clock', `${clock}; out of time = ${{ queue: "the coach's queue picks", wheel: 'a random pick', skip: 'turn skipped' }[d.fallback]}`]);
  }
  if (d.evolutionLine) out.push(['Evolutions', 'Drafting a Pokémon takes its whole evolution line']);
  out.push(['Trades', t.tradesSeason === 0 ? 'None' : [t.tradesSeason === null ? 'No limit' : `${plural(t.tradesSeason, 'trade')} per team`, t.tradesUntilWeek ? `until week ${t.tradesUntilWeek}` : '', tiered && t.tradeTierRange !== null ? `at most ${plural(t.tradeTierRange, 'tier')} apart` : '', t.midweekLock ? "none between a coach's battles in the same week" : '', t.approval === 'host' ? 'a host approves each' : ''].filter(Boolean).join(', ')]);
  if (t.freeAgency) {
    const fa = [t.freeAgentsSeason !== null ? `${t.freeAgentsSeason} per season` : '', t.freeAgentsWeek !== null ? `${t.freeAgentsWeek} per week${t.stacking ? ' (unused ones carry over)' : ''}` : ''].filter(Boolean);
    out.push(['Free agency', (fa.join(', ') || 'No limit') + (d.graceHours && fa.length ? `; no limit for the first ${d.graceHours < 72 ? `${d.graceHours} hours` : d.graceHours === 168 ? 'week' : `${d.graceHours / 24} days`} after the draft` : '')]);
  } else out.push(['Free agency', 'Off']);
  const wk = Object.keys(s.weekBattles).length || s.changes.length ? ' (some weeks differ)' : '';
  out.push(['Season', `${s.weeks === null ? 'Everyone plays everyone once' : plural(s.weeks, 'week')}, ${plural(s.battlesPerWeek, 'battle')} a week${wk}${s.divisions > 1 ? `, ${s.divisions} divisions` : ''}`]);
  out.push(['Battles', `${{ singles: 'Singles', doubles: 'Doubles', vgc: 'VGC' }[s.battle]}, ${s.bring === s.pick ? `${s.bring} Pokémon` : `bring ${s.bring}, pick ${s.pick}`}, best of ${s.bestOf}`]);
  const g = [s.gimmicks.mega && 'Mega Evolution', s.gimmicks.tera && 'Terastallization', s.gimmicks.dynamax && 'Dynamax'].filter(Boolean);
  out.push(['Gimmicks', g.length ? g.join(', ') : 'None']);
  out.push(['Playoffs', s.playoffTeams ? `Top ${s.playoffTeams}, ${s.playoffElim} elimination, best of ${s.playoffBestOf}` : 'None']);
  return out;
}

/** Four short facts for the template picker. */
export function templateFacts(c: LeagueConfig): { draft: string; team: string; battles: string; season: string } {
  const d = c.draft, s = c.season;
  const lim = c.tiers.filter((x) => x.max !== null);
  const draft = d.style === 'points' ? `${d.budget} points` : d.style === 'tiers' ? (lim.length === c.tiers.length && lim.length ? lim.map((x) => `${x.max} ${x.name}`).join(' · ') : `Tiers${c.caps.length ? `, max ${c.caps.map((x) => `${x.max} ${x.tiers.join('/')}`).join(', ')}` : ''}`) : d.style === 'auction' ? 'Auction' : 'Any Pokémon';
  return {
    draft,
    team: d.teamMin ? `${d.teamMin}–${d.teamSize} Pokémon` : `${d.teamSize} Pokémon`,
    battles: `${{ singles: 'Singles', doubles: 'Doubles', vgc: 'VGC' }[s.battle]} ${s.bring === s.pick ? `${s.bring}v${s.bring}` : `bring ${s.bring} pick ${s.pick}`}${s.bestOf === 3 ? ', Bo3' : ''}`,
    season: `${s.weeks === null ? 'Round robin' : `${s.weeks} weeks`}, ${s.battlesPerWeek}/week`,
  };
}

/** What a coach's roster must still satisfy. */
export function checkRoster(c: LeagueConfig, picks: { tier: string; points: number }[]): string[] {
  const errs: string[] = [];
  const d = c.draft;
  if (picks.length > d.teamSize) errs.push(`A roster holds at most ${d.teamSize} Pokémon.`);
  if (d.style === 'points' && d.budget !== null) { const used = picks.reduce((n, p) => n + p.points, 0); if (used > d.budget) errs.push(`That is ${used} points; the limit is ${d.budget}.`); }
  if (d.style !== 'free') for (const t of c.tiers) if (t.max !== null) { const n = picks.filter((p) => p.tier === t.name).length; if (n > t.max) errs.push(`At most ${t.max} ${t.name} Pokémon (you have ${n}).`); }
  for (const cap of c.caps) { const n = picks.filter((p) => cap.tiers.includes(p.tier)).length; if (n > cap.max) errs.push(`At most ${cap.max} Pokémon from ${cap.tiers.join('/')} (you have ${n}).`); }
  return errs;
}

/** Playoff bracket shape for the preview: first-round pairings by seed (0 = bye) and the number of rounds. */
export function playoffPlan(teams: number): { size: number; rounds: number; first: [number, number][] } {
  if (teams < 2) return { size: 0, rounds: 0, first: [] };
  let size = 2; while (size < teams) size *= 2;
  const order = (n: number): number[] => (n === 1 ? [1] : order(n / 2).flatMap((s) => [s, n + 1 - s]));
  const seeds = order(size), first: [number, number][] = [];
  for (let i = 0; i < seeds.length; i += 2) first.push([seeds[i] <= teams ? seeds[i] : 0, seeds[i + 1] <= teams ? seeds[i + 1] : 0]);
  return { size, rounds: Math.log2(size), first };
}

/** Battles per week in a given week (1-based), after mid-season changes. */
export const bpwIn = (s: Season, week: number) => s.weekBattles?.[week] ?? s.changes.filter((x) => x.fromWeek <= week).at(-1)?.battlesPerWeek ?? s.battlesPerWeek;
/** Regular-season length: the set number of weeks, or enough weeks for every team to play every other once. */
export function seasonWeeks(s: Season, teams: number): number | null {
  if (s.weeks !== null) return s.weeks;
  if (teams < 2) return null;
  const g = Math.ceil(teams / Math.max(1, Math.min(s.divisions, Math.floor(teams / 2) || 1))); // biggest division
  let left = g % 2 ? g : g - 1, w = 0; // rounds in a round robin (odd = one bye a round)
  while (left > 0 && w < 104) { w++; left -= bpwIn(s, w); }
  return w;
}
/** The week a date falls in (1 = the first 7 days from the start), or 0 before the start. */
export const weekAt = (startIso: string | null, at = new Date()) => { if (!startIso) return 0; const d = (at.getTime() - Date.parse(startIso)) / 864e5; return d < 0 ? 0 : Math.floor(d / 7) + 1; };

// ── Weekly schedule (Grant, 19 DEC 2026: a "bracket" for the week battles) ──
export type Game = { week: number; a: string; b: string };
/** Round robin by the circle method, split into divisions (team i goes to division i % divisions), packed into weeks by
 *  battles a week (bpwIn; 0 = week off). Auto weeks = every team plays every other in its division once; a set number of
 *  weeks repeats the rounds (home/away swapped) until the weeks are full. Team order is shuffled by `seed`, so it is stable. */
export function buildSchedule(teamIds: string[], s: Season, seed = ''): Game[] {
  let h = 2166136261; for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
  const ids = [...teamIds]; for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const d = Math.max(1, Math.min(s.divisions, Math.floor(ids.length / 2) || 1));
  const groups = [...Array(d)].map((_, g) => ids.filter((_, i) => i % d === g));
  const roundsOf = (g: string[]): [string, string][][] => {
    const t: (string | null)[] = g.length % 2 ? [...g, null] : [...g]; const n = t.length, out: [string, string][][] = [];
    for (let r = 0; r < n - 1; r++) {
      const games: [string, string][] = [];
      for (let i = 0; i < n / 2; i++) { const x = t[i], y = t[n - 1 - i]; if (x && y) games.push(r % 2 ? [y, x] : [x, y]); }
      out.push(games); t.splice(1, 0, t.pop()!);
    }
    return out;
  };
  const per = groups.map(roundsOf), base = Math.max(0, ...per.map((r) => r.length));
  if (!base) return [];
  const round = (k: number): [string, string][] => per.flatMap((r) => { if (!r.length) return []; const g = r[k % r.length]; return Math.floor(k / r.length) % 2 ? g.map(([a, b]) => [b, a] as [string, string]) : g; });
  const games: Game[] = []; let k = 0;
  const lastWeek = s.weeks ?? 104;
  for (let w = 1; w <= lastWeek && (s.weeks !== null || k < base); w++) {
    for (let i = 0; i < bpwIn(s, w) && (s.weeks !== null || k < base); i++, k++) for (const [a, b] of round(k)) games.push({ week: w, a, b });
  }
  return games;
}
export type Result = { week: number; a: string; b: string; wa: number; wb: number };
export const gameKey = (g: { week: number; a: string; b: string }) => `${g.week}:${g.a}:${g.b}`;
/** Standings from reported results: wins, losses, game difference (games won minus lost), sorted. */
export function standings(teamIds: string[], games: Game[], results: Result[]): { id: string; w: number; l: number; diff: number; played: number }[] {
  const res = new Map(results.map((r) => [gameKey(r), r]));
  const t = new Map(teamIds.map((id) => [id, { id, w: 0, l: 0, diff: 0, played: 0 }]));
  for (const g of games) {
    const r = res.get(gameKey(g)); if (!r || r.wa === r.wb) continue;
    const A = t.get(g.a), B = t.get(g.b); if (!A || !B) continue;
    A.played++; B.played++; A.diff += r.wa - r.wb; B.diff += r.wb - r.wa;
    if (r.wa > r.wb) { A.w++; B.l++; } else { B.w++; A.l++; }
  }
  return [...t.values()].sort((x, y) => y.w - x.w || x.l - y.l || y.diff - x.diff);
}
