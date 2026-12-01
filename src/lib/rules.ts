// Everything an event can customize. Stored as JSON on the event row.

export type DrawRules = {
  kind: 'none' | 'letters' | 'types' | 'colors';
  count: number;          // how many are drawn (2)
  keep: number;           // how many the player keeps (letters: 2, monotype draft: 1)
  pool: string[];         // letters or types on the wheel
  unique: boolean;        // true: a letter/type someone kept is gone for everyone else
  redraw: string[][];     // drawing all of a set lets the player redraw one of them (e.g. [["U","Q"]])
  ironSurname: boolean;   // Iron Paradoxes count under their second word
};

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
  fullSets: boolean;      // true: moves/abilities/items must be filled in, not only the names
};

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
  style: 'singles' | 'doubles' | 'triples' | 'vgc';
  bring: '6v6' | '3v3' | '6p4';
};

export const STYLES: [Rules['style'], string][] = [['singles', 'Singles'], ['doubles', 'Doubles'], ['triples', 'Triples'], ['vgc', 'VGC']];
export const BRINGS: [Rules['bring'], string][] = [['6v6', '6v6'], ['3v3', '3v3'], ['6p4', 'Bring 6 pick 4']];
export const formatLabel = (r: Pick<Rules, 'style' | 'bring'>) =>
  `${STYLES.find((s) => s[0] === r.style)?.[1] ?? 'VGC'}, ${(BRINGS.find((b) => b[0] === r.bring)?.[1] ?? 'Bring 6 pick 4').replace('Bring', 'bring')}`;

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export const defaultRules = (): Rules => ({
  draw: { kind: 'none', count: 2, keep: 2, pool: LETTERS, unique: false, redraw: [], ironSurname: true },
  team: { size: 6, restrictedMax: -1, bans: [], banMoves: [], banAbilities: [], banItems: [], itemClause: true, speciesClause: true, level: 50, fullSets: true },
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
      r.draw = { kind: 'letters', count: 2, keep: 2, pool: LETTERS.filter((l) => l !== 'X' && l !== 'Y'), unique: false, redraw: [['U', 'Q']], ironSurname: true };
      r.team.restrictedMax = 2;
      r.team.bans = ['Terapagos', 'Necrozma', '=Landorus', 'Deoxys', 'Mewtwo', 'Lugia', 'Ho-Oh', 'Kyogre', 'Groudon', 'Rayquaza', 'Dialga', 'Palkia', 'Giratina', 'Darkrai', 'Shaymin', 'Arceus', 'Reshiram', 'Zekrom', 'Kyurem', 'Genesect', 'Yveltal', 'Xerneas', 'Zygarde', 'Solgaleo', 'Lunala', 'Magearna', 'Marshadow', 'Melmetal', 'Zacian', 'Zamazenta', 'Eternatus', 'Urshifu', 'Calyrex', 'Spectrier', 'Glastrier', 'Chien-Pao', 'Chi-Yu', 'Ogerpon', 'Koraidon', 'Miraidon', 'Roaring Moon', 'Flutter Mane', 'Iron Bundle', 'Gouging Fire', 'Raging Bolt'];
      r.team.banMoves = ['Baton Pass', 'Fissure', 'Guillotine', 'Horn Drill', 'Sheer Cold', 'Minimize', 'Double Team'];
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
  vgc: { label: 'Standard: no draw', rules: defaultRules },
};

/** Fill in anything missing (older events, partial forms). */
export const normalizeRules = (r: any): Rules => {
  const d = defaultRules();
  const out = { ...d, ...r, draw: { ...d.draw, ...r?.draw }, team: { ...d.team, ...r?.team }, bracket: { ...d.bracket, ...r?.bracket } };
  if (!r?.style) { // older events: guess from the old free-text label
    const f = String(r?.format ?? '').toLowerCase();
    out.style = f.includes('singles') ? 'singles' : f.includes('triples') ? 'triples' : f.includes('doubles') && !f.includes('vgc') ? 'doubles' : 'vgc';
    out.bring = f.includes('3v3') ? '3v3' : f.includes('6v6') ? '6v6' : '6p4';
  }
  out.format = formatLabel(out);
  return out;
};

/** Plain-language summary for the event page. */
export function describe(r: Rules): [string, string][] {
  const out: [string, string][] = [['Format', r.format]];
  const b = r.bracket;
  const br = { single: 'Single elimination', double: 'Double elimination', swiss: 'Swiss', roundrobin: 'Round robin' }[b.type];
  out.push(['Bracket', `${br}${b.type === 'swiss' ? `${b.swissRounds ? `, ${b.swissRounds} rounds` : ''}${b.topCut ? `, top ${b.topCut} cut` : ''}` : ''}${b.type === 'single' && b.thirdPlace ? ', 3rd-place match' : ''}, best of ${b.bestOf}`]);
  out.push(['Seeding', b.seeding === 'random' ? 'Shuffled when the bracket starts' : 'In sign-up order']);
  const d = r.draw;
  if (d.kind !== 'none') {
    const what = d.kind;
    out.push(['Draw', `Draw ${d.count} ${what}${d.keep < d.count ? `, keep ${d.keep}` : ''}. ${d.unique ? `Each ${what.slice(0, -1)} goes to one player only.` : 'Other players can get the same ones.'}`]);
    const left = d.kind === 'letters' ? LETTERS.filter((l) => !d.pool.includes(l)) : [];
    if (left.length) out.push(['Not in the draw', left.join(', ')]);
    if (d.redraw.length) out.push(['Redraw', d.redraw.map((s) => `drawing ${s.join(' and ')} together lets you redraw one`).join('; ')]);
    if (d.kind === 'letters' && d.ironSurname) out.push(['Prefix names', 'count under their second word (Iron Hands is H)']);
    if (d.kind === 'colors') out.push(['Colors', 'the Pokédex color of each Pokémon (as listed on ARdex/Bulbapedia)']);
  }
  const t = r.team;
  out.push(['Team', `${t.size} Pokémon, Level ${t.level}${t.speciesClause ? ', no duplicate Pokédex numbers' : ''}${t.itemClause ? ', no duplicate items' : ''}`]);
  if (t.restrictedMax >= 0) out.push(['Restricted', `Up to ${t.restrictedMax} Legendary, Mythical, Ultra Beast or Paradox Pokémon`]);
  if (t.bans.length) out.push(['Banned Pokémon', t.bans.map((b) => (b.startsWith('=') ? `${b.slice(1)} (only this form)` : b)).join(', ')]);
  if (t.banMoves.length) out.push(['Banned moves', t.banMoves.join(', ')]);
  if (t.banAbilities.length) out.push(['Banned abilities', t.banAbilities.join(', ')]);
  if (t.banItems?.length) out.push(['Banned items', t.banItems.join(', ')]);
  out.push(['Team sheets', r.sheets === 'closed' ? 'Closed: opponents see your Pokémon only' : r.sheets === 'open' ? 'Open: opponents see full sets' : 'Hidden: only hosts see teams']);
  return out;
}
