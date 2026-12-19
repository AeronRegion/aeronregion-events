// Smogon tiers + base stat totals for the Draft League pool builder's "Fill" buttons (Grant, 19 DEC 2026).
// Reads ARdex's species.json (ARdex sits next to this repo) and writes src/data/league/smogon.json:
// { "<Pokémon name>": [singlesTier, doublesTier, natDexTier, bst] } for every name in our dex.json.
import fs from 'node:fs';
const sp = JSON.parse(fs.readFileSync('../aeronregion-dex/src/data/species.json', 'utf8'));
const dex = JSON.parse(fs.readFileSync('src/data/dex.json', 'utf8'));
const have = new Set(dex.mons.map((m) => m.n));
const clean = (t) => (t || '').replace(/[()]/g, '') || '';
const out = {};
for (const s of sp) if (have.has(s.name)) out[s.name] = [clean(s.tier), clean(s.doublesTier), clean(s.natDexTier), s.bst];
fs.writeFileSync('src/data/league/smogon.json', JSON.stringify(out));
console.log(Object.keys(out).length, 'Pokémon written');
