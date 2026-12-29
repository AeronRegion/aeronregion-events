// ARdex vs team submission (Grant, 23 DEC 2026: "run many checks to make sure it matches team submissions").
// ARdex's Teambuilder marks a Pokémon usable when /api/dex/events lists it in `legal` (= usable()). This checks, for every
// Pokémon and many rule sets (every regulation, every preset, host edits like banned stones or a banned "X-Mega"),
// that checkTeam accepts exactly those Pokémon: Megas are entered the way players do (base @ stone).
// Run: node --experimental-strip-types scripts/ardex-match.ts   (exit 1 on any mismatch)
import { mons, findMon, stoneOf, megaFor, holderOf } from '../src/lib/dex.ts';
import { usable, checkTeam } from '../src/lib/team.ts';
import { defaultRules, PRESETS, type Rules } from '../src/lib/rules.ts';
import { REGS, applyReg, regById, itemInGame } from '../src/lib/regs.ts';

const sets: [string, Rules][] = [];
const noDraw = (r: Rules) => { r.draw = { ...r.draw, kind: 'none' }; return r; };
for (const g of REGS) sets.push([`reg ${g.id}`, noDraw(applyReg(defaultRules(), g) as Rules)]);
for (const [k, p] of Object.entries(PRESETS)) sets.push([`preset ${k}`, noDraw(p.rules())]);
// host edits on top of regulations: ban a stone, ban a Mega by name, ban a base Pokémon, allow something outside the reg
const edits: [string, (r: Rules) => void][] = [
  ['ban Blastoisinite', (r) => r.team.banItems.push('Blastoisinite')],
  ['ban Blastoise-Mega by name', (r) => r.team.bans.push('Blastoise-Mega')],
  ['ban Charizard (all forms)', (r) => r.team.bans.push('Charizard')],
  ['ban =Charizard only', (r) => r.team.bans.push('=Charizard')],
  ['ban Meowstic-F-Mega', (r) => r.team.bans.push('Meowstic-F-Mega')],
  ['ban Meowstic-M-Mega', (r) => r.team.bans.push('Meowstic-M-Mega')],
  ['ban Tatsugiri-Curly-Mega', (r) => r.team.bans.push('Tatsugiri-Curly-Mega')],
  ['ban Shadow Tag', (r) => r.team.banAbilities.push('Shadow Tag')],
  ['ban Levitate + Intimidate', (r) => r.team.banAbilities.push('Levitate', 'Intimidate')],
  ['ban Rusted Sword + Rusted Shield', (r) => r.team.banItems.push('Rusted Sword', 'Rusted Shield')],
  ['ban Secret Sword', (r) => r.team.banMoves.push('Secret Sword')],
  ['base stat over 100', (r) => { r.team.statOver = 100; }],
  ['base stat over 130', (r) => { r.team.statOver = 130; }],
  ['Mega Evolution off', (r) => { r.team.gimmicks = { ...r.team.gimmicks, mega: false }; }],
  ['ban every stone', (r) => r.team.banItems.push(...mons.filter((m) => /-Mega/.test(m.n)).map((m) => stoneOf(m.n)).filter((x): x is string => !!x))],
];
for (const id of ['nd-ru', 'nd-uu', 'nd-ou', 'reg-i', 'sm-uu', 'sm-doublesuu', 'sm-ou', 'sd-gen7ou', 'sd-gen9nationaldexmonotype']) {
  const g = REGS.find((x) => x.id === id); if (!g) continue;
  for (const [label, f] of edits) { const r = noDraw(applyReg(defaultRules(), g) as Rules); f(r); sets.push([`reg ${id} + ${label}`, r]); }
}
for (const [label, f] of edits) { const r = noDraw(defaultRules()); f(r); sets.push([`no reg + ${label}`, r]); }

const NOISE = /add its|exactly \d+ Pokémon|Tera type/;
let bad = 0, checked = 0;
const show = new Map<string, string[]>();
for (const [name, rules] of sets) {
  rules.team.require = { item: false, ability: false, moves: false, tera: false }; rules.team.fullSets = false;
  for (const m of mons) {
    if (/-(Gmax|Totem|Primal)|^Eternatus-Eternamax/.test(m.n)) continue; // battle-only: never entered on a team
    let text = m.n;
    // forms that need an item are entered holding one the game has (old gens: Giratina-Origin's Griseous Core isn't in them; Showdown checks the form there)
    if (m.ri?.length) { const reg = regById(rules.team.reg); const it = m.ri.find((x) => !reg || itemInGame(x, reg)); if (it) text = `${m.n} @ ${it}`; }
    if (/-Mega/.test(m.n)) { const st = stoneOf(m.n); if (!st) continue; const f = m.n.slice(m.b.length + 1).replace(/-?Mega(-[XYZ])?$/, ''); const base = (rules.team.statOver && holderOf(m.n)) || (f && findMon(`${m.b}-${f}`)) || findMon(m.b); if (!base) continue; // stat rule: the exact form that Mega Evolves
      // forms with no holder of their own on the site (Tatsugiri-Droopy, Magearna-Original) can only be entered by the Mega's name
      text = megaFor(base, st)?.n === m.n ? `${base.n} @ ${st}` : m.n; }
    const ardex = usable(m, rules.team);
    const res = checkTeam(text, rules, []);
    const errs = res.issues.filter((x) => (x.slot === 0) && !NOISE.test(x.msg));
    const submit = errs.length === 0; checked++;
    if (ardex !== submit) {
      bad++;
      const k = `${name}`; const l = show.get(k) ?? []; if (l.length < 8) l.push(`${m.n}: ARdex ${ardex ? 'usable' : 'refused'}, submission ${submit ? 'accepted' : 'refused (' + errs.map((e) => e.msg).join('; ') + ')'}`); show.set(k, l);
    }
  }
}
for (const [k, l] of show) { console.log(`\n${k}`); for (const x of l) console.log('  ' + x); }
console.log(`\n${sets.length} rule sets, ${checked} Pokémon checks, ${bad} mismatch(es)`);
process.exit(bad ? 1 : 0);
