// Little Cup candidates: every unevolved Pokémon that can evolve (any game), limited to names in src/data/dex.json.
// The event page lists the ones a Little Cup regulation doesn't allow ("Not in Scarlet & Violet"). Run: node scripts/lcbase.mjs
import { Dex } from '@pkmn/dex';
import { readFileSync, writeFileSync } from 'node:fs';
const names = new Set(JSON.parse(readFileSync('src/data/dex.json', 'utf8')).mons.map((m) => m.n));
const out = Dex.species.all().filter((s) => s.num > 0 && s.evos?.length && !s.prevo && !s.battleOnly && !['CAP', 'Custom'].includes(s.isNonstandard) && names.has(s.name)).map((s) => s.name).sort();
writeFileSync('src/data/lc-base.json', JSON.stringify(out) + '\n');
console.log(out.length, 'Little Cup candidates');
