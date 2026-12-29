// Pokémon, item and move names (built by scripts/dex.mjs from @pkmn/dex).
import data from '../data/dex.json' with { type: 'json' };

export type Mon = { s: number[]; /* base stats HP Atk Def SpA SpD Spe */ n: string; b: string; num: number; t: string[]; g?: string; a: string; ab: string[]; c: string; cs?: string; fo?: string; bf?: string; nfe?: 1; ri?: string[]; rm?: string };
export const mons = data.mons as Mon[];
export const items: string[] = data.items;
export const abilities: string[] = data.abilities;
const megaStoneIds = new Set((data.megaStones as string[]).map((n) => n.toLowerCase().replace(/[^a-z0-9]/g, '')));
/** Mega Stones can't be used with Terastallization. */
/** The Mega Stone a Mega form needs (none for Rayquaza-Mega). */
export const stoneOf = (megaName: string): string | null => (data as any).megaStoneOf?.[megaName] ?? null;
/** The exact form that Mega Evolves into this Mega (Floette-Mega: Floette-Eternal), else null. */
export const holderOf = (megaName: string): Mon | null => { const h = (data as any).megaHolder?.[megaName]; return h ? byId.get(toId(h)) ?? null : null; };
/** The Mega this Pokémon becomes holding this stone (Blastoise + Blastoisinite -> Blastoise-Mega), else null. */
export const megaFor = (m: Mon, item: string | undefined): Mon | null => {
  if (!item) return null; const id = item.toLowerCase().replace(/[^a-z0-9]/g, '');
  const all = Object.entries((data as any).megaStoneOf ?? {}) as [string, string][];
  const fits = all.filter(([, st]) => st.toLowerCase().replace(/[^a-z0-9]/g, '') === id).map(([mega]) => byId.get(toId(mega))).filter((x): x is Mon => !!x && x.b === m.b);
  if (!fits.length) return null;
  // the holder's own form decides (Meowstic-F -> Meowstic-F-Mega, Meowstic (M) -> Meowstic-M-Mega, Tatsugiri (Curly) -> Tatsugiri-Curly-Mega); Verifier, 23 DEC 2026
  const form = m.fo || m.bf;
  return (form && fits.find((x) => x.n === `${m.b}-${form}-Mega`)) || fits.find((x) => x.n === `${m.b}-Mega`) || fits[0];
};
export const MEGA_STONES = data.megaStones as string[];
export const isMegaStone = (item: string | undefined) => !!item && megaStoneIds.has(item.toLowerCase().replace(/[^a-z0-9]/g, ''));
export const moveList = data.moves as [string, string][];
/** Pokédex colors (the draw pool for color draws) and a swatch for each. */
export const COLORS = ['Red', 'Blue', 'Yellow', 'Green', 'Black', 'Brown', 'Purple', 'Gray', 'White', 'Pink'];
export const COLOR_HEX: Record<string, string> = { Red: '#e3350d', Blue: '#3a7bd5', Yellow: '#f2c81e', Green: '#43a047', Black: '#2b2b2b', Brown: '#8b5a2b', Purple: '#8e44ad', Gray: '#9e9e9e', White: '#f4f4f4', Pink: '#f06292' };
export const moves: string[] = (data.moves as [string, string][]).map((m) => m[0]);
const moveTypes = new Map((data.moves as [string, string][]).map(([n, t]) => [n.toLowerCase().replace(/[^a-z0-9]/g, ''), t]));
/** A move's type (for the type badge on team sheets). */
export const moveType = (name: string) => moveTypes.get(name.toLowerCase().replace(/[^a-z0-9]/g, '')) ?? null;

// accents folded first so "Flabébé" -> "flabebe" (dropping é made it "flabb", which matched nothing)
export const toId = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const byId = new Map(mons.map((m) => [toId(m.n), m]));
const itemIds = new Map(items.map((i) => [toId(i), i]));
const moveIds = new Map(moves.map((m) => [toId(m), m]));

// Showdown also accepts a few spellings we fold here (e.g. "Flutter Mane" vs "Fluttermane").
export const findMon = (name: string) => byId.get(toId(name)) ?? null;
export const findItem = (name: string) => itemIds.get(toId(name)) ?? null;
export const findMove = (name: string) => moveIds.get(toId(name)) ?? null;

export const SPR = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites';
/** Our own copies, served by ARdex (aeronregion-dex scripts/sprites.py): GitHub refuses visitors who load many images (Grant, 29 DEC 2026: images slow). */
export const OWN = 'https://dex.aeronregion.net/sprites';
export const boxIcon = (m: Mon | null) => (m ? `${OWN}/box/${m.a}.png` : '');
export const artUrl = (m: Mon | null) => (m ? `${OWN}/home/${m.a}.webp` : '');
export const itemIcon = (item: string) => `${OWN}/items/${item.toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-')}.png`;

export const TYPES = ['Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];
// PokeAPI's own type ids (sprite file names)
const API_TYPES = ['Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark', 'Fairy'];
export const typeId = (t: string) => API_TYPES.indexOf(t) + 1;
export const typeIcon = (t: string) => `${OWN}/types/${typeId(t)}.png`;

/** Restricted = Legendary (incl. sub-legendary), Mythical, Ultra Beast or Paradox. */
export const isRestricted = (m: Mon) => !!m.g;

/** The letter a Pokémon counts under. Iron Paradoxes use their second word (Iron Hands -> H) when ironSurname is on. */
export const letterOf = (m: Mon, ironSurname = true, overrides: Record<string, string> = {}) => {
  const base = m.b;
  if (overrides[m.n]) return overrides[m.n]; // a form's own letter (Rotom-Wash = W)
  if (overrides[base]) return overrides[base];
  if (ironSurname && /^Iron /.test(base)) return base.slice(5, 6).toUpperCase();
  return base.slice(0, 1).toUpperCase();
};

// Form names the way ARdex shows them (aeronregion-dex src/lib/data.ts formLabel): "Landorus (Therian)", "Alolan Ninetales", "Mega Charizard X".
const REGION: Record<string, string> = { Alola: 'Alolan', Galar: 'Galarian', Hisui: 'Hisuian', Paldea: 'Paldean' };
export const formLabel = (m: Pick<Mon, 'b' | 'fo'>) => {
  if (!m.fo) return m.b;
  const [first, ...rest] = m.fo.split('-');
  if (REGION[first]) return `${REGION[first]} ${m.b}${rest.length ? ` (${rest.join(' ')})` : ''}`;
  if (first === 'Mega') return `Mega ${m.b}${rest.length ? ' ' + rest.join(' ') : ''}`;
  if (m.fo.endsWith('-Mega')) return `Mega ${m.b} (${m.fo.replace(/-Mega$/, '').replace(/-/g, ' ')})`;
  if (first === 'Primal') return `Primal ${m.b}`;
  return `${m.b} (${m.fo.replace(/-/g, ' ')})`;
};
/** The base form named when it matters: "Landorus (Incarnate)". */
export const exactLabel = (m: Mon) => (!m.fo && m.bf ? `${m.b} (${m.bf})` : formLabel(m));

/** League tier lists write forms the way players say them ("Hisuian Arcanine", "Charizard Y", "BM Ursaluna"): map to the dex form. */
const LREGION: Record<string, string> = { Alolan: 'Alola', Galarian: 'Galar', Hisuian: 'Hisui', Paldean: 'Paldea' };
const SPECIAL: Record<string, string> = { 'BM Ursaluna': 'Ursaluna-Bloodmoon', 'Eternal Floette': 'Floette-Eternal', 'Lycanroc Midday': 'Lycanroc' };
export function leagueMon(name: string): Mon | null {
  const n = name.trim(); const direct = findMon(n); if (direct) return direct;
  if (SPECIAL[n]) return findMon(SPECIAL[n]);
  const rg = n.match(/^(Alolan|Galarian|Hisuian|Paldean) (\S+)(?: (.+))?$/);
  if (rg) return findMon([rg[2], LREGION[rg[1]], rg[3]].filter(Boolean).join('-')) ?? findMon(`${rg[2]}-${LREGION[rg[1]]}`);
  const mg = n.match(/^(.+) ([XYZ])$/);
  if (mg) return findMon(`${mg[1]}-Mega-${mg[2]}`) ?? findMon(`${mg[1]}-Mega`);
  if (/-M$/.test(n)) return findMon(n.slice(0, -2));
  return null;
}
