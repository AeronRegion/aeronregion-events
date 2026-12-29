// Builds src/data/dex.json: every Pokémon (with forms) and item, small enough for the Worker.
// Sprite ids (art) come from ARdex's species.json when it sits next to this repo; otherwise the dex number.
import { Dex } from '@pkmn/dex';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const ardex = '../aeronregion-dex/src/data/species.json';
const art = new Map();
if (existsSync(ardex)) for (const s of JSON.parse(readFileSync(ardex, 'utf8'))) art.set(s.name, s.art);

// Pokédex color per species number, from PokeAPI's pokemon_species.csv (forms share their species' color)
const COLORS = JSON.parse(readFileSync('scripts/data/colors.json', 'utf8'));
// Per-form Pokédex colors (Bulbapedia's list) and estimated shiny colors, from ARdex's src/data/colors.json (14 DEC 2026)
const ardexColors = '../aeronregion-dex/src/data/colors.json';
const FORM_COLORS = existsSync(ardexColors) ? JSON.parse(readFileSync(ardexColors, 'utf8')) : {};
// PokeAPI's own ids for forms (pokemon.csv identifier -> id), so form icons/art are the right picture
// (ARdex reuses the base id for some forms, e.g. Ogerpon's masks; those get corrected here).
const PIDS = JSON.parse(readFileSync('scripts/data/pokeapi-ids.json', 'utf8'));
const slug = (x) => x.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const formArt = (s, fallback) => {
  if (!s.forme) return fallback;
  if (fallback && fallback !== String(s.num)) return fallback; // ARdex already has a form id
  const b = slug(s.baseSpecies), f = slug(s.forme), first = f.split('-')[0];
  for (const c of [`${b}-${f}`, `${b}-${f}-mask`, `${b}-${first}`, `${b}-${f}-forme`, `${b}-${f}-form`]) if (PIDS[c]) return String(PIDS[c]);
  return fallback;
};
const TAGS = { 'Restricted Legendary': 'L', 'Sub-Legendary': 'L', 'Mythical': 'M', 'Ultra Beast': 'U', 'Paradox': 'P' };
// @pkmn/dex leaves the tags off the Indigo Disk / DLC paradoxes; without them they don't count toward restricted slots (03 DEC 2026).
const EXTRA_TAGS = { 'Iron Crown': 'P', 'Iron Boulder': 'P', 'Gouging Fire': 'P', 'Raging Bolt': 'P' };
// Megas whose Cobbleverse abilities differ from @pkmn (ARdex's scripts/data/cobbleverse-megas.json: Mega Tatsugiri = Drizzle,
// Mega Darkrai = Dark Aura, Mega Heatran = Filter), so ability bans lock them out the same way ARdex shows them (Verifier, 25 DEC 2026)
const CV_MEGAS = existsSync('../aeronregion-dex/scripts/data/cobbleverse-megas.json') ? JSON.parse(readFileSync('../aeronregion-dex/scripts/data/cobbleverse-megas.json', 'utf8')).overrides : {};
const mons = [];
for (const s of Dex.species.all()) {
  if (s.num <= 0 || s.isNonstandard === 'CAP' || s.isNonstandard === 'Custom' || s.isNonstandard === 'LGPE') continue;
  if (/Gmax|Totem/.test(s.forme)) continue;
  if (art.size && !art.has(s.name)) continue; // same Pokémon and forms as ARdex // battle-only forms (Crowned, Primal, Mega…) stay so form toggles match ARdex
  const tags = [...new Set([...s.tags.map((t) => TAGS[t]), EXTRA_TAGS[s.baseSpecies]].filter(Boolean))].join('');
  mons.push({ n: s.name, s: Object.values(s.baseStats), b: s.baseSpecies, num: s.num, t: s.types, ...(tags && { g: tags }), a: formArt(s, art.get(s.name) ?? String(s.num)), ab: Object.values(CV_MEGAS[s.id]?.abilities ?? s.abilities), c: FORM_COLORS[s.id]?.c ?? COLORS[s.num] ?? 'Gray', cs: FORM_COLORS[s.id]?.s ?? FORM_COLORS[s.id]?.c ?? COLORS[s.num] ?? 'Gray', ...(s.forme && { fo: s.forme }), ...(s.baseForme && { bf: s.baseForme }), ...(s.nfe && { nfe: 1 }),
    // what the form can't exist without (Zacian-Crowned: Rusted Sword, Keldeo-Resolute: Secret Sword); Megas use megaStoneOf
    ...((s.requiredItems || s.requiredItem) && !/-Mega/.test(s.name) && { ri: s.requiredItems ?? [s.requiredItem] }), ...(s.requiredMove && { rm: s.requiredMove }) });
}
const items = Dex.items.all().filter((i) => i.isNonstandard !== 'CAP').map((i) => i.name);
const moves = Dex.moves.all().filter((m) => !m.isZ && !m.isMax && m.isNonstandard !== 'CAP').map((m) => [m.name, m.type]);
const abilities = Dex.abilities.all().filter((a) => a.num > 0 && a.isNonstandard !== 'CAP').map((a) => a.name).sort();
const megaStones = Dex.items.all().filter((i) => i.megaStone).map((i) => i.name);
// Mega form -> its stone, so a banned stone bans its Mega everywhere (Grant, 23 DEC 2026: Mega Blastoise showed as usable on ARdex in AR Natdex RU)
const megaStoneOf = {};
for (const i of Dex.items.all()) if (i.megaStone) for (const m of Object.values(typeof i.megaStone === 'string' ? { x: i.megaStone } : i.megaStone)) megaStoneOf[m] = i.name;
// Mega form -> the exact form that Mega Evolves into it (Floette-Eternal, Zygarde-Complete), for base-stat rules
const megaHolder = {};
for (const i of Dex.items.all()) if (i.megaStone && typeof i.megaStone !== 'string') for (const [h, m] of Object.entries(i.megaStone)) megaHolder[m] = h;
writeFileSync('src/data/dex.json', JSON.stringify({ mons, items, moves, abilities, megaStones, megaStoneOf, megaHolder }));
console.log(`${mons.length} Pokémon, ${items.length} items, ${moves.length} moves`);
