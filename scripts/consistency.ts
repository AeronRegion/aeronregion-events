// Rules consistency check: for every regulation event type, each Mega must be allowed exactly when its base Pokémon is,
// unless it has a reason in UU_EXCEPTIONS. Prints every split so odd ones (one Mega banned, its twin not) can't hide.
import { mons, findMon, stoneOf, toId } from '../src/lib/dex.ts';
import { usable, UU_EXCEPTIONS, UU_REGS } from '../src/lib/team.ts';
import { PRESETS } from '../src/lib/rules.ts';
import { REGS } from '../src/lib/regs.ts';

const known = new Map(UU_EXCEPTIONS.map((e) => [e.name, e.reason]));
const base = PRESETS.alphabet.rules().team;
let bad = 0;
for (const reg of REGS) {
  const t = { ...base, reg: reg.id, bans: [] as string[], banItems: [...base.banItems, ...reg.megaBans] };
  for (const m of mons) {
    if (!/-Mega/.test(m.n)) continue;
    const b = findMon(m.n.split('-Mega')[0]) ?? (m.b ? findMon(m.b) : null);
    if (!b) continue;
    const a = usable(m, t), ab = usable(b, t);
    if (a === ab) continue;
    // a Mega whose stone is banned (the regulation's own megaBans, e.g. Blastoisinite in National Dex RU) is refused on purpose (23 DEC 2026)
    const st = stoneOf(m.n), stoneBan = !!st && reg.megaBans.some((b) => toId(b) === toId(st));
    const why = stoneBan ? `${st} is banned in ${reg.name}` : UU_REGS.has(reg.id) ? known.get(m.n) : undefined;
    console.log(`${why ? 'ok  ' : 'FLAG'} ${reg.id}: ${m.n} ${a ? 'allowed' : 'refused'}, base ${b.n} ${ab ? 'allowed' : 'refused'}${why ? ` (${why})` : ''}`);
    if (!why) bad++;
  }
}
// Mega twins: Latios/Latias are the pair that looked inconsistent, so always say where the twin stands.
for (const e of UU_EXCEPTIONS) if (e.name.endsWith('-Mega')) {
  const twins = mons.filter((m) => /-Mega/.test(m.n) && m.n !== e.name && ['Latias', 'Latios'].some((x) => e.name.startsWith(x)) && ['Latias', 'Latios'].some((x) => m.n.startsWith(x)));
  for (const w of twins) console.log(`note: ${e.name} refused, twin ${w.n} ${usable(w, { ...base, reg: [...UU_REGS][0], bans: [] }) ? 'ALLOWED' : 'refused'}`);
}
console.log(bad ? `\n${bad} unexplained difference(s)` : '\nNo unexplained differences.');
process.exit(bad ? 1 : 0);
