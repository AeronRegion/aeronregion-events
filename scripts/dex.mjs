// Builds src/data/dex.json: every Pokémon (with forms) and item, small enough for the Worker.
// Sprite ids (art) come from ARdex's species.json when it sits next to this repo; otherwise the dex number.
import { Dex } from '@pkmn/dex';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const ardex = '../aeronregion-dex/src/data/species.json';
const art = new Map();
if (existsSync(ardex)) for (const s of JSON.parse(readFileSync(ardex, 'utf8'))) art.set(s.name, s.art);

// Pokédex color per species number, from PokeAPI's pokemon_species.csv (forms share their species' color)
const COLORS = JSON.parse(readFileSync('scripts/data/colors.json', 'utf8'));
const TAGS = { 'Restricted Legendary': 'L', 'Sub-Legendary': 'L', 'Mythical': 'M', 'Ultra Beast': 'U', 'Paradox': 'P' };
const mons = [];
for (const s of Dex.species.all()) {
  if (s.num <= 0 || s.isNonstandard === 'CAP' || s.isNonstandard === 'Custom' || s.isNonstandard === 'LGPE') continue;
  if (s.battleOnly && !/Mega/.test(s.forme)) continue;
  const tags = [...new Set(s.tags.map((t) => TAGS[t]).filter(Boolean))].join('');
  mons.push({ n: s.name, b: s.baseSpecies, num: s.num, t: s.types, ...(tags && { g: tags }), a: art.get(s.name) ?? String(s.num), ab: Object.values(s.abilities), c: COLORS[s.num] ?? 'Gray', ...(s.forme && { fo: s.forme }), ...(s.baseForme && { bf: s.baseForme }) });
}
const items = Dex.items.all().filter((i) => i.isNonstandard !== 'CAP').map((i) => i.name);
const moves = Dex.moves.all().filter((m) => !m.isZ && !m.isMax && m.isNonstandard !== 'CAP').map((m) => [m.name, m.type]);
const abilities = Dex.abilities.all().filter((a) => a.num > 0 && a.isNonstandard !== 'CAP').map((a) => a.name).sort();
writeFileSync('src/data/dex.json', JSON.stringify({ mons, items, moves, abilities }));
console.log(`${mons.length} Pokémon, ${items.length} items, ${moves.length} moves`);
