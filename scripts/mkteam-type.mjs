// Test helper: a legal 6-Pokémon team of one type (non-restricted), for seed-local.sh.
import fs from 'node:fs';
const { mons } = JSON.parse(fs.readFileSync(new URL('../src/data/dex.json', import.meta.url)));
const type = process.argv[2], items = ['Leftovers', 'Life Orb', 'Focus Sash', 'Sitrus Berry', 'Choice Scarf', 'Assault Vest'];
const seen = new Set(), out = [];
for (const m of mons) { if (out.length >= 6) break; if (!m.t.includes(type) || m.g || m.n !== m.b || seen.has(m.num)) continue; seen.add(m.num); out.push(`${m.n} @ ${items[out.length]}\nAbility: ${m.ab[0]}\n- Protect\n- Substitute`); }
console.log(out.join('\n\n'));
