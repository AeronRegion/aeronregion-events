// Everything an event can customize. Stored as JSON on the event row.

/** UU-only event rules (team.ts): Grant, 07 DEC 2026, "only use UU and lower". */
export const UU_REGS = new Set(['sm-uu', 'sm-doublesuu']);
/** Regulations with a shared-base-stat rule. Showdown keeps it in code, not in its rule list, so regs.json doesn't have it (Grant, 28 DEC 2026). */
export const REG_STAT_OVER: Record<string, number> = { 'sd-gen9statmons': 100 };

const COLOR_POOL = ['Red', 'Blue', 'Yellow', 'Green', 'Black', 'Brown', 'Purple', 'Gray', 'White', 'Pink'];

export type DrawRules = {
  kind: 'none' | 'letters' | 'types' | 'colors';
  count: number;          // how many are drawn (2)
  keep: number;           // how many the player keeps (letters: 2, monotype draft: 1)
  pool: string[];         // letters or types on the wheel
  unique: boolean;        // true: a letter/type someone kept is gone for everyone else
  redraw: string[][];     // drawing all of a set lets the player redraw one of them (e.g. [["U","Q"]])
  neverPair?: string[][]; // never drawn together: once one comes out, the others cannot (e.g. [["Q","U"]])
  ironSurname: boolean;   // Iron Paradoxes count under their second word
  letterOverrides?: Record<string, string>; // species -> letter it counts under (host's choice)
  colorOverrides?: Record<string, { c?: string; s?: string }>; // color draws: Pokémon name -> host's normal (c) / shiny (s) color
  shiny?: boolean | 'both'; // color draws: true = shiny color only (estimated, ARdex /colors/), 'both' = Pokédex OR shiny color counts (Grant, 15 DEC 2026)
};

/** The color a Pokémon counts as in a color draw (Pokédex color, or shiny color when the host picked shiny). */
type ColMon = { n?: string; c: string; cs?: string };
type ColDraw = { shiny?: boolean | 'both'; colorOverrides?: Record<string, { c?: string; s?: string }> };
/** The Pokémon's normal and shiny colors after the host's per-event edits (Grant, 15 DEC 2026: custom colors). */
export const colorsFor = (m: ColMon, d: ColDraw) => { const o = (m.n && d.colorOverrides?.[m.n]) || {}; return { c: o.c ?? m.c, cs: o.s ?? m.cs ?? m.c }; };
export const colorOf = (m: ColMon, d: ColDraw) => { const x = colorsFor(m, d); return d.shiny === true ? x.cs : x.c; };
/** Every color a Pokémon counts as: one, or both its Pokédex and shiny colors when the host picked "either". */
export const colorsOf = (m: ColMon, d: ColDraw) => { const x = colorsFor(m, d); return d.shiny === 'both' ? [...new Set([x.c, x.cs])] : [colorOf(m, d)]; };
/** Must the Pokémon be shiny to count? Shiny-only draws: always. "Either" draws: when only its shiny color fits. */
export const mustBeShiny = (m: ColMon, d: ColDraw, kept: string[]) => { const x = colorsFor(m, d); return d.shiny === true || (d.shiny === 'both' && !kept.includes(x.c) && kept.includes(x.cs)); };
/** Does the Pokémon fit any of the kept colors? */
export const colorFits = (m: ColMon, d: ColDraw, kept: string[]) => colorsOf(m, d).some((c) => kept.includes(c));

/** Battle gimmicks, listed Yes / No on every event (Grant, 29 DEC 2026: "so we can know if tera is allowed"). null = an older event that never said. */
export type GimmickSet = { mega: boolean | null; tera: boolean | null; dynamax: boolean | null };
export const GIMMICKS: [keyof GimmickSet, string][] = [['mega', 'Mega Evolution'], ['tera', 'Terastallization'], ['dynamax', 'Dynamax']];
/** Reads the Yes / No buttons; a gimmick the form doesn't have keeps its value. */
export const formGimmicks = (get: (k: string) => unknown, cur: GimmickSet): GimmickSet =>
  Object.fromEntries(GIMMICKS.map(([k]) => { const v = get(`g_${k}`); return [k, v === 'yes' ? true : v === 'no' ? false : cur[k]]; })) as GimmickSet;

export type TeamRules = {
  size: number;           // Pokémon per team (6)
  restrictedMax: number;  // Legendary / Mythical / Ultra Beast / Paradox slots (-1 = no limit)
  bans: string[];         // "Kyogre" bans every form; "=Landorus" bans only that exact form
  banMoves: string[];
  banAbilities: string[];
  banItems: string[];
  itemClause: boolean;
  speciesClause: boolean;
  level: number;
  fullSets: boolean;      // old events only; replaced by require
  require: { item: boolean; ability: boolean; moves: boolean; tera: boolean }; // what players must fill in for each Pokémon
  restrictedGroups: string[]; // which groups count as restricted: L Legendary, M Mythical, P Paradox, U Ultra Beast
  restrictedExtra: string[];  // more Pokémon that count as restricted (same syntax as bans)
  restrictedExclude?: string[]; // Pokémon taken off the restricted list even though their group counts
  allow?: string[];       // host-allowed Pokémon outside the regulation's game/Pokédex (same syntax as bans; Grant, 09 DEC 2026)
  banOHKO: boolean;       // Fissure, Guillotine, Horn Drill, Sheer Cold
  allowMegas?: boolean;   // no longer read: Megas always follow their base (Grant, 06 DEC 2026)
  gimmicks: GimmickSet;   // Mega No bans every Mega Stone, Tera No drops Tera types; Dynamax is listed only
  statOver?: number | null; // Statmons: every Pokémon on a team shares one base stat over this number (null = off; Grant, 28 DEC 2026)
  reg?: string;           // regulation/tier id from regs.json: only Pokémon and items in its game/Pokédex are allowed
};

export const OHKO_MOVES = ['Fissure', 'Guillotine', 'Horn Drill', 'Sheer Cold'];
export const RESTRICT_GROUPS: [string, string][] = [['L', 'Legendaries'], ['M', 'Mythicals'], ['P', 'Paradoxes'], ['U', 'Ultra Beasts']];

export type BracketRules = {
  type: 'single' | 'double' | 'swiss' | 'roundrobin';
  bestOf: number;
  swissRounds: number;    // 0 = automatic (log2 of players, rounded up)
  topCut: number;         // swiss only: 0 = no cut, else 2/4/8/16
  seeding: 'random' | 'signup';
  thirdPlace: boolean;    // single elimination: play a 3rd-place match
  grandFinalReset: boolean; // double elimination: second final if the losers-side player wins the first
};

export type Rules = {
  draw: DrawRules;
  team: TeamRules;
  bracket: BracketRules;
  sheets: 'closed' | 'open' | 'hidden'; // closed: opponents see names only (bring 6, pick 4); open: full sets
  format: string;         // shown label, made from style + bring (formatLabel)
  style: 'singles' | 'doubles' | 'triples' | 'vgc' | 'multi'; // multi: 2v2, each player controls one Pokémon on their side; pairs play the bracket (lib/pairs.ts)
  bring: '6v6' | '3v3' | '6p4' | '4e'; // 4e: Multi Battles, each player brings 4 (8 per side)
  maxTeams?: number | null; // sign-up cap: players, or pairs in Multi (Grant, 15 DEC 2026: 10 teams, one per color); null = no cap
};

/** Most players who can sign up (a Multi team is 2 players). */
export const maxPlayers = (r: Pick<Rules, 'maxTeams' | 'style'>) => (r.maxTeams ? r.maxTeams * (r.style === 'multi' ? 2 : 1) : null);

export const STYLES: [Rules['style'], string][] = [['singles', 'Singles'], ['doubles', 'Doubles'], ['triples', 'Triples'], ['vgc', 'VGC'], ['multi', 'Multi (pairs)']];
/** Multi Battles (Grant, 14 DEC 2026): players pair up (2 per side), each submits 4 (8 per side), and the bracket is played by pairs. */
export const isMulti = (r: Pick<Rules, 'style'>) => r.style === 'multi';
export const MULTI_HINT = 'Multi Battle: 2v2, each player controls one Pokémon on their side. Players sign up alone, then pair up on the Players page (invite, the other accepts). Each player submits one team of 4, so each side has 8 Pokémon; the bracket is played by pairs. With a draw, a pair draws together once they are paired, and both partners use that draw.';
export const BRINGS: [Rules['bring'], string][] = [['6v6', '6v6'], ['3v3', '3v3'], ['6p4', 'Bring 6 pick 4'], ['4e', '4 each (8 per side)']];
export const formatLabel = (r: Pick<Rules, 'style' | 'bring'>) =>
  `${STYLES.find((s) => s[0] === r.style)?.[1] ?? 'VGC'}, ${(BRINGS.find((b) => b[0] === r.bring)?.[1] ?? 'Bring 6 pick 4').replace('Bring', 'bring')}`;

/** Filled in by regs.ts (kept here as names only, so rules.ts doesn't load the regulation data). */
export const regNames: Record<string, string> = {};
export const regGimmicks: Record<string, GimmickSet> = {};

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export const defaultRules = (): Rules => ({
  draw: { kind: 'none', count: 2, keep: 2, pool: LETTERS, unique: false, redraw: [], ironSurname: true },
  team: { size: 6, restrictedMax: -1, bans: [], banMoves: [], banAbilities: [], banItems: [], itemClause: true, speciesClause: true, level: 50, fullSets: true, require: { item: true, ability: true, moves: true, tera: false }, restrictedGroups: ['L', 'M', 'P', 'U'], restrictedExtra: [], banOHKO: false, statOver: null, gimmicks: { mega: true, tera: true, dynamax: false } },
  bracket: { type: 'single', bestOf: 3, swissRounds: 0, topCut: 8, seeding: 'random', thirdPlace: false, grandFinalReset: true },
  sheets: 'closed',
  format: 'VGC, bring 6 pick 4',
  style: 'vgc',
  bring: '6p4',
});

/** Presets for the formats Aeron Region runs. Hosts start from one and change anything. */
export const PRESETS: Record<string, { label: string; rules: () => Rules }> = {
  alphabet: {
    label: 'Letter draw: draw 2 letters (Alphabet Draw)',
    rules: () => {
      const r = defaultRules();
      r.draw = { kind: 'letters', count: 2, keep: 2, pool: LETTERS.filter((l) => l !== 'X' && l !== 'Y'), unique: false, redraw: [], neverPair: [['Q', 'U']], ironSurname: true, letterOverrides: { 'Tapu Koko': 'K', 'Tapu Lele': 'L', 'Tapu Bulu': 'B', 'Tapu Fini': 'F' } };
      r.team.restrictedMax = 2;
      r.team.bans = ['Terapagos', 'Necrozma', '=Landorus', 'Deoxys', 'Mewtwo', 'Lugia', 'Ho-Oh', 'Kyogre', 'Groudon', 'Rayquaza', 'Dialga', 'Palkia', 'Giratina', 'Darkrai', 'Shaymin', 'Arceus', 'Reshiram', 'Zekrom', 'Kyurem', 'Genesect', 'Yveltal', 'Xerneas', 'Zygarde', 'Solgaleo', 'Lunala', 'Magearna', 'Marshadow', 'Melmetal', 'Zacian', 'Zamazenta', 'Eternatus', 'Urshifu', 'Calyrex', 'Spectrier', 'Glastrier', 'Chien-Pao', 'Chi-Yu', 'Ogerpon', 'Koraidon', 'Miraidon', 'Roaring Moon', 'Flutter Mane', 'Iron Bundle', 'Gouging Fire', 'Raging Bolt'];
      r.team.banMoves = ['Baton Pass', 'Minimize', 'Double Team'];
      r.team.banOHKO = true;
      r.team.banAbilities = ['Moody', 'Snow Cloak', 'Sand Veil', 'Commander'];
      r.bracket = { ...r.bracket, type: 'single', bestOf: 3, seeding: 'random' };
      return r;
    },
  },
  monotype: {
    label: 'Type draw: draw 2 types, keep 1 (Draft Monotype)',
    rules: () => {
      const r = defaultRules();
      r.draw = { kind: 'types', count: 2, keep: 1, pool: ['Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'], unique: true, redraw: [], ironSurname: true };
      return r;
    },
  },
  colors: {
    label: 'Color draw: draw 1 Pokédex color',
    rules: () => {
      const r = defaultRules();
      r.draw = { kind: 'colors', count: 1, keep: 1, pool: [...COLOR_POOL], unique: false, redraw: [], ironSurname: true };
      return r;
    },
  },
  shinycolors: {
    label: 'Shiny color draw: draw 1 shiny color',
    rules: () => {
      const r = defaultRules();
      r.draw = { kind: 'colors', count: 1, keep: 1, pool: [...COLOR_POOL], unique: false, redraw: [], ironSurname: true, shiny: true };
      return r;
    },
  },
  bothcolors: {
    label: 'Color draw (normal or shiny): draw 1 color',
    rules: () => {
      const r = defaultRules();
      r.draw = { kind: 'colors', count: 1, keep: 1, pool: [...COLOR_POOL], unique: false, redraw: [], ironSurname: true, shiny: 'both' };
      return r;
    },
  },
  multicolors: {
    label: 'Multi Color Draw: 10 pairs, one color each',
    rules: () => {
      const r = defaultRules();
      r.style = 'multi'; r.bring = '4e'; r.team.size = 4; r.maxTeams = 10;
      r.draw = { kind: 'colors', count: 1, keep: 1, pool: [...COLOR_POOL], unique: true, redraw: [], ironSurname: true };
      return r;
    },
  },
  vgc: { label: 'Standard: no draw', rules: defaultRules },
};

/** Fill in anything missing (older events, partial forms). */
export const normalizeRules = (r: any): Rules => {
  const d = defaultRules();
  const out = { ...d, ...r, draw: { ...d.draw, ...r?.draw }, team: { ...d.team, ...r?.team }, bracket: { ...d.bracket, ...r?.bracket } };
  if (out.draw.kind === 'letters' && out.draw.neverPair === undefined) { out.draw.neverPair = out.draw.redraw; out.draw.redraw = []; } // Grant: U+Q means "never drawn together"
  out.draw.neverPair ??= [];
  if (!r?.team?.require) { const fs = r?.team?.fullSets ?? true; out.team.require = { item: fs, ability: fs, moves: fs, tera: false }; }
  if (!r?.team?.restrictedGroups) out.team.restrictedGroups = ['L', 'M', 'P', 'U'];
  if (!r?.team?.restrictedExtra) out.team.restrictedExtra = [];
  if (!r?.team?.gimmicks) { // made before the Yes / No setting: the regulation says, or Tera was asked for; otherwise unknown
    const g = regGimmicks[out.team.reg ?? ''], stones = (out.team.banItems ?? []).filter((x: string) => /ite( [XYZ])?$/.test(x)).length;
    out.team.gimmicks = r ? { mega: stones < 60 ? true : null, /* most stones banned by hand: the ban list decides, so never an enforced No */ tera: out.team.require.tera ? true : g?.tera ?? null, dynamax: g?.dynamax ?? null } : d.team.gimmicks;
  }
  if (out.team.gimmicks.tera === false && out.team.require.tera) out.team.require = { ...out.team.require, tera: false };
  if (r?.team?.statOver === undefined) out.team.statOver = REG_STAT_OVER[out.team.reg ?? ''] ?? null; // Statmons events made before the setting existed
  if (r?.team && r.team.banOHKO === undefined) { // older events listed OHKO moves by name
    const ids = (r.team.banMoves ?? []).map((x: string) => x.toLowerCase());
    out.team.banOHKO = OHKO_MOVES.every((m) => ids.includes(m.toLowerCase()));
    if (out.team.banOHKO) out.team.banMoves = out.team.banMoves.filter((x) => !OHKO_MOVES.some((m) => m.toLowerCase() === x.toLowerCase()));
  }
  if (!r?.style) { // older events: guess from the old free-text label
    const f = String(r?.format ?? '').toLowerCase();
    out.style = f.includes('singles') ? 'singles' : f.includes('triples') ? 'triples' : f.includes('doubles') && !f.includes('vgc') ? 'doubles' : 'vgc';
    out.bring = f.includes('3v3') ? '3v3' : f.includes('6v6') ? '6v6' : '6p4';
  }
  // Multi Battles (Grant, 14 DEC 2026): each player submits 4, 8 per side; 4e only exists for Multi
  if (out.style === 'multi') { out.bring = '4e'; out.team.size = 4; }
  else if (out.bring === '4e') out.bring = '6p4';
  out.format = formatLabel(out);
  return out;
};

/** Plain-language summary for the event page. */
export function describe(r: Rules): [string, string][] {
  const out: [string, string][] = [['Format', r.format]];
  if (isMulti(r)) out.push(['Pairs', 'Teams of 2: invite a partner on the Players page; only accepted pairs enter the bracket. Each player submits a team of 4 (8 Pokémon per side).']);
  const b = r.bracket;
  const br = { single: 'Single elimination', double: 'Double elimination', swiss: 'Swiss', roundrobin: 'Round robin' }[b.type];
  out.push(['Bracket', `${br}${b.type === 'swiss' ? `${b.swissRounds ? `, ${b.swissRounds} rounds` : ''}${b.topCut ? `, top ${b.topCut} cut` : ''}` : ''}${b.type === 'single' && b.thirdPlace ? ', 3rd-place match' : ''}, best of ${b.bestOf}`]);
  out.push(['Seeding', b.seeding === 'random' ? 'Shuffled when the bracket starts' : 'In sign-up order']);
  const d = r.draw;
  if (d.kind !== 'none') {
    const what = d.kind;
    out.push(['Draw', `Draw ${d.count} ${what}${d.keep < d.count ? `, keep ${d.keep}` : ''}. ${d.unique ? `Unique ${what}: no two players get the same one.` : 'Other players can get the same ones.'}`]);
    const left = d.kind === 'letters' ? LETTERS.filter((l) => !d.pool.includes(l)) : [];
    if (left.length) out.push(['Inactive letters', left.join(', ')]);
    if (d.neverPair?.length) out.push(['Never drawn together', d.neverPair.map((s) => s.join(' + ')).join(', ')]);
    if (d.redraw.length) out.push(['Redraw', d.redraw.map((s) => `drawing ${s.join(' and ')} together lets you redraw one`).join('; ')]);
    if (d.kind === 'letters' && d.ironSurname) out.push(['Iron Paradoxes', 'count under their second word (Iron Hands is H)']);
    if (d.kind === 'letters' && Object.keys(d.letterOverrides ?? {}).length) out.push(['Letter overrides', Object.entries(d.letterOverrides!).map(([k, v]) => `${k} = ${v}`).join(', ')]);
    if (d.kind === 'colors') out.push(['Colors', d.shiny === 'both' ? "each Pokémon's Pokédex color or its shiny color: either one counts (the draw page lists the Pokémon you can use; ✨ = must be shiny)" : d.shiny ? "each Pokémon's shiny color (the draw page lists the Pokémon you can use; they must be shiny)" : 'the Pokédex color of each Pokémon (as listed on ARdex/Bulbapedia; forms can differ)']);
  }
  const t = r.team;
  if (t.reg) out.push(['Regulation', regNames[t.reg] ?? t.reg]);
  out.push(['Team', `${t.size} Pokémon, Level ${t.level}${t.speciesClause ? ', no duplicate Pokédex numbers' : ''}${t.itemClause ? ', no duplicate items' : ''}`]);
  if (t.statOver) out.push(['Base stat', `All Pokémon on a team share one base stat over ${t.statOver} (HP, Attack, Defense, Sp. Atk, Sp. Def or Speed). A Mega needs it before and after Mega Evolving.`]);
  if (t.restrictedMax >= 0) out.push(['Restricted slots', `${t.restrictedMax} (${[...RESTRICT_GROUPS.filter(([g]) => t.restrictedGroups.includes(g)).map(([, l]) => l), ...(t.restrictedExtra.length ? ['listed Pokémon'] : [])].join(', ') || 'listed Pokémon'})`]);
  if (t.banOHKO) out.push(['OHKO moves', 'Banned (Fissure, Guillotine, Horn Drill, Sheer Cold)']);
  if (t.bans.length) out.push(['Banned Pokémon', t.bans.map((b) => (b.startsWith('=') ? `${b.slice(1)} (only this form)` : b)).join(', ')]);
  if (t.banMoves.length) out.push(['Banned moves', t.banMoves.join(', ')]);
  if (t.banAbilities.length) out.push(['Banned abilities', t.banAbilities.join(', ')]);
  if (t.banItems?.length) out.push(['Banned items', t.banItems.join(', ')]);
  out.push(['Team sheets', r.sheets === 'closed' ? 'Closed: opponents see your Pokémon only' : r.sheets === 'open' ? 'Open: opponents see full sets' : 'Hidden: only hosts see teams']);
  return out;
}
