// Builds public/teamdata.json for the entry page's team builder: Pokémon (icon, types, abilities),
// items (sprite), moves (type) and which moves each Pokémon can learn (any game; forms fall back to their base form,
// evolutions include their pre-evolutions' moves). Run after scripts/dex.mjs.
import { Dex } from '@pkmn/dex';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const data = JSON.parse(readFileSync('src/data/dex.json', 'utf8'));
const SPR = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites';
const id = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const moves = data.moves; // [name, type]
const moveIdx = new Map(moves.map(([n], i) => [id(n), i]));
const cache = new Map();
async function learn(name) {
  if (cache.has(name)) return cache.get(name);
  const out = new Set();
  let sp = Dex.species.get(name);
  const seen = new Set();
  while (sp?.exists && !seen.has(sp.id)) {
    seen.add(sp.id);
    let ls = (await Dex.learnsets.get(sp.id))?.learnset;
    if (!ls && sp.baseSpecies !== sp.name) ls = (await Dex.learnsets.get(id(sp.baseSpecies)))?.learnset;
    if (!ls && sp.changesFrom) ls = (await Dex.learnsets.get(id(sp.changesFrom)))?.learnset;
    for (const m of Object.keys(ls ?? {})) if (moveIdx.has(m)) out.add(moveIdx.get(m));
    sp = sp.prevo ? Dex.species.get(sp.prevo) : (sp.baseSpecies !== sp.name ? Dex.species.get(sp.baseSpecies) : null);
  }
  const arr = [...out].sort((a, b) => a - b);
  cache.set(name, arr);
  return arr;
}
const REGION = { Alola: 'Alolan', Galar: 'Galarian', Hisui: 'Hisuian', Paldea: 'Paldean' };
// same as ARdex's formLabel (src/lib/dex.ts formLabel)
const formLabel = (m) => {
  if (!m.fo) return m.b;
  const [first, ...rest] = m.fo.split('-');
  if (REGION[first]) return `${REGION[first]} ${m.b}${rest.length ? ` (${rest.join(' ')})` : ''}`;
  if (first === 'Mega') return `Mega ${m.b}${rest.length ? ' ' + rest.join(' ') : ''}`;
  if (m.fo.endsWith('-Mega')) return `Mega ${m.b} (${m.fo.replace(/-Mega$/, '').replace(/-/g, ' ')})`;
  if (first === 'Primal') return `Primal ${m.b}`;
  return `${m.b} (${m.fo.replace(/-/g, ' ')})`;
};
const mons = [], learnsets = [];
for (const m of data.mons) {
  mons.push([m.n, `${SPR}/pokemon/versions/generation-vii/icons/${m.a}.png`, `${SPR}/pokemon/other/home/${m.a}.png`, m.t.join('/'), m.ab, formLabel(m), Object.values(Dex.species.get(m.n).baseStats), Dex.species.get(m.n).abilities.H ?? '']);
  learnsets.push(await learn(m.n));
}
// ARdex's checked text fixes (src/data/*-effects.json there, PokemonDB/Bulbapedia-checked; Grant, 13 DEC 2026), when
// ARdex sits next to this repo, so both builders show the same corrected text (Fur Coat, Ice Scales, Let's Go moves…)
const fix = (f) => existsSync(`../aeronregion-dex/src/data/${f}`) ? JSON.parse(readFileSync(`../aeronregion-dex/src/data/${f}`, 'utf8')) : {};
const abFix = fix('ability-effects.json'), mvFix = fix('move-effects.json'), itFix = fix('item-effects.json');
if (!Object.keys(abFix).length) console.warn('ARdex not found next to this repo: text fixes not applied');
const items = data.items.map((n) => [n, `${SPR}/items/${n.toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-')}.png`, itFix[id(n)]?.desc ?? (Dex.items.get(n).shortDesc || Dex.items.get(n).desc || ''), Dex.items.get(n).megaStone ? 1 : 0]);
// moves with what the Showdown/ARdex move lists show: [name, type, category, power, accuracy, pp, short description]
// (Max / G-Max Moves: Showdown's placeholder power is left out, as on ARdex; fixed 160s stay)
const moveInfo = moves.map(([n, t]) => {
  const m = Dex.moves.get(n), f = mvFix[m.id] ?? {};
  const pow = (m.isMax && m.basePower !== 160) ? null : (m.basePower || null);
  return [n, t, m.category, f.power ?? pow, f.acc ?? (m.accuracy === true ? null : m.accuracy), f.pp ?? m.pp, f.short ?? (m.shortDesc || m.desc || '')];
});
const abilityText = Object.fromEntries(Dex.abilities.all().filter((a) => a.num > 0).map((a) => [a.name, abFix[a.id]?.short ?? (a.shortDesc || a.desc || '')]));
writeFileSync('public/teamdata.json', JSON.stringify({ mons, items, moves: moveInfo, learn: learnsets, abilities: abilityText }));
console.log(`teamdata: ${mons.length} Pokémon, ${learnsets.filter((l) => !l.length).length} without moves`);
