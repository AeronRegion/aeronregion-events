// Old Challonge events -> AR Events brackets (Grant, 09 DEC 2026: "import all previous events from the Challonge Aeron Region community page").
// Input: scripts/data/challonge.txt, one tournament per line, copied from each tournament's public .json (see the header of that file's builder in docs/changelog.md).
// Output: src/data/challonge-import.json: name, date, type, players (seed order) and a finished AR Events bracket built by replaying every Challonge result.
// Run: node --experimental-strip-types scripts/challonge.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { createBracket, setResult, placings, BYE, type Bracket } from '../src/lib/bracket.ts';

const MONTHS: Record<string, string> = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' };
const out: unknown[] = [];
for (const line of readFileSync('scripts/data/challonge.txt', 'utf8').trim().split('\n')) {
  const [slug, txt, type, , , names, ms] = line.split('|');
  // "AR Monotype Scramble 2Single EliminationMinecraft13Nov 29Ended" -> name, last day
  const m = txt.match(/^(.*?)(?:2v2 )?(Single|Double) EliminationMinecraft(\d+)(.*?)Ended$/)!;
  const name = m[1].trim();
  const days = [...m[4].matchAll(/([A-Z][a-z]{2}) (\d{1,2})/g)];
  const [mon, day] = days[days.length - 1].slice(1);
  const date = `2026-${MONTHS[mon]}-${day.padStart(2, '0')}T23:00:00Z`; // evening ET; only the day is shown
  const players = names.split(',');
  const ids = players.map((_, i) => `p${i}`);
  let br: Bracket = createBracket(type.startsWith('double') ? 'double' : 'single', ids, { thirdPlace: false, reset: true });
  const todo = ms.trim().split(' ').map((s) => { const [ident, round, p1, p2, , , sc, w, f] = s.split(':'); const [s1, s2] = sc ? sc.split('-').map(Number) : [NaN, NaN]; return { ident, round: +round, a: `p${p1}`, b: `p${p2}`, s1, s2, w: `p${w}`, forfeit: f === 'F' }; });
  const done = new Set<string>();
  for (let progress = true; progress;) {
    progress = false;
    for (const c of todo) {
      if (done.has(c.ident)) continue;
      const mm = br.matches.find((x) => !x.win && ((x.a === c.a && x.b === c.b) || (x.a === c.b && x.b === c.a)));
      if (!mm) continue;
      let ws = c.w === c.a ? c.s1 : c.s2, ls = c.w === c.a ? c.s2 : c.s1;
      if (!(ws > ls)) { ws = 1; ls = 0; } // forfeits and 0-0 results: count as 1-0 for the recorded winner
      const winA = mm.a === c.w;
      br = setResult(br, mm.id, winA ? ws : ls, winA ? ls : ws);
      done.add(c.ident); progress = true;
    }
  }
  const missed = todo.filter((c) => !done.has(c.ident));
  const pl = placings(br).map((g) => g.map((id) => players[+id.slice(1)]));
  console.log(`${name}: ${players.length} players, ${done.size}/${todo.length} matches${missed.length ? ` MISSED ${missed.map((c) => c.ident).join(',')}` : ''}, stage ${br.stage}; 1st ${pl[0]?.join('/')}, 2nd ${pl[1]?.join('/')}, 3rd ${pl[2]?.join('/')}`);
  if (missed.length || br.stage !== 'done') throw new Error(`${name} did not replay cleanly`);
  out.push({ challonge: slug, name, date, type: br.type, teams: /2v2|Multibattle|Draw2v2/.test(txt), players, bracket: br });
}
writeFileSync('src/data/challonge-import.json', JSON.stringify(out));
console.log('wrote', out.length, 'events');
