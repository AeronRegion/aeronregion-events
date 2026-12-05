import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBracket, setResult, clearResult, nextSwiss, placings, standings, BYE, seedOrder, reshuffle, hasResults, addLate, type Bracket } from '../src/lib/bracket.ts';

const players = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const ready = (br: Bracket) => br.matches.filter((m) => !m.win && m.a && m.b && m.a !== BYE && m.b !== BYE);
// play everything; lower seed number wins unless `upset`
function playOut(br: Bracket, upset = () => Math.random() < 0.3) {
  for (let guard = 0; guard < 1000; guard++) {
    const r = ready(br);
    if (!r.length) {
      if (br.type === 'swiss' && br.stage === 'main') { br = nextSwiss(br); continue; }
      break;
    }
    for (const m of r) {
      const aBetter = br.players.indexOf(m.a!) < br.players.indexOf(m.b!);
      const aWins = upset() ? !aBetter : aBetter;
      br = setResult(br, m.id, aWins ? 2 : 1, aWins ? 1 : 2);
    }
  }
  return br;
}

test('seed order keeps 1 and 2 apart', () => {
  assert.deepEqual(seedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);
});

for (const type of ['single', 'double', 'swiss', 'roundrobin'] as const) {
  test(`${type}: every size from 2 to 33 finishes`, () => {
    for (let n = 2; n <= 33; n++) {
      for (let rep = 0; rep < 5; rep++) {
        const br = playOut(createBracket(type, players(n), { thirdPlace: n >= 4, topCut: n >= 8 ? 4 : 0 }));
        assert.equal(br.stage, 'done', `${type} n=${n} stuck`);
        assert.equal(ready(br).length, 0);
        const pl = placings(br).flat();
        assert.ok(pl.length >= Math.min(n, 2), `${type} n=${n} placings`);
        assert.equal(new Set(pl).size, pl.length, 'no duplicates in placings');
        assert.ok(!pl.includes(BYE));
        // nobody plays twice in the same round of the same side
        const seen = new Set<string>();
        for (const m of br.matches) for (const p of [m.a, m.b]) if (p && p !== BYE) {
          const k = `${m.side}${m.r}:${p}`; assert.ok(!seen.has(k), `${type} n=${n} ${k} twice`); seen.add(k);
        }
        if (type === 'double') {
          const losses = new Map<string, number>();
          for (const m of br.matches) if (m.win && m.a !== BYE && m.b !== BYE) { const l = m.win === 'a' ? m.b! : m.a!; losses.set(l, (losses.get(l) ?? 0) + 1); }
          const champ = placings(br)[0][0];
          for (const [p, c] of losses) assert.ok(c <= 2, `${p} lost ${c} times`);
          assert.ok((losses.get(champ) ?? 0) <= 1, 'champion lost at most once');
          for (const p of players(n)) if (p !== champ) assert.ok((losses.get(p) ?? 0) >= 1, `${p} never lost but isn't champion`);
        }
        if (type === 'single') for (const p of players(n)) if (p !== placings(br)[0][0]) assert.ok(br.matches.some((m) => m.side === 'W' && m.win && (m.win === 'a' ? m.b : m.a) === p), `${p} not eliminated`);
      }
    }
  });
}

test('single elim with no upsets: seed 1 wins, seed 2 second', () => {
  const br = playOut(createBracket('single', players(13)), () => false);
  assert.deepEqual(placings(br).slice(0, 2), [['p1'], ['p2']]);
});

test('double elim: grand final reset happens only when the losers-side player wins', () => {
  let br = createBracket('double', players(4));
  br = playOut(br, () => false);
  assert.equal(br.matches.find((m) => m.id === 'F2')!.b, BYE);
  let br2 = createBracket('double', players(4));
  for (const m of ready(br2)) br2 = setResult(br2, m.id, 2, 0); // a wins first round
  for (let i = 0; i < 20; i++) for (const m of ready(br2)) br2 = setResult(br2, m.id, m.id === 'F1' ? 0 : 2, m.id === 'F1' ? 2 : 0);
  const f2 = br2.matches.find((m) => m.id === 'F2')!;
  assert.notEqual(f2.b, BYE);
  assert.equal(br2.stage, 'done');
});

test('fixing a result: allowed until later matches are played, then refused', () => {
  let br = createBracket('single', players(4));
  br = setResult(br, 'W1-1', 2, 0);
  br = setResult(br, 'W1-1', 0, 2); // fix: other player won
  assert.equal(br.matches.find((m) => m.id === 'W2-1')!.a, 'p4');
  br = setResult(br, 'W1-2', 2, 1);
  br = setResult(br, 'W2-1', 2, 0);
  assert.throws(() => setResult(br, 'W1-1', 2, 0), /Later matches/);
  br = clearResult(br, 'W2-1');
  br = setResult(br, 'W1-1', 2, 0);
  assert.equal(br.matches.find((m) => m.id === 'W2-1')!.a, 'p1');
});

test('swiss: no rematches in small events, byes rotate', () => {
  for (let rep = 0; rep < 30; rep++) {
    let br = createBracket('swiss', players(7), { swissRounds: 3 });
    br = playOut(br);
    const pairs = new Set<string>();
    for (const m of br.matches.filter((m) => m.side === 'S' && m.b !== BYE)) {
      const k = [m.a, m.b].sort().join('-'); assert.ok(!pairs.has(k), 'rematch ' + k); pairs.add(k);
    }
    const byes = br.matches.filter((m) => m.b === BYE).map((m) => m.a);
    assert.equal(new Set(byes).size, byes.length, 'same player got two byes');
    assert.equal(standings(br).length, 7);
  }
});

test('Swiss top cut keeps the Swiss finish order for its seeds', () => {
  let br = createBracket('swiss', players(7), { swissRounds: 3, topCut: 4 });
  for (let r = 0; r < 3; r++) {
    for (const m of br.matches) if (!m.win && m.a && m.b && m.a !== BYE && m.b !== BYE) br = setResult(br, m.id, 2, 0);
    br = nextSwiss(br);
  }
  assert.equal(br.stage, 'cut');
  const top = standings(br).slice(0, 4).map((s) => s.id);
  assert.deepEqual(br.cutOrder, top);
});

test('reshuffle keeps players and settings until a result is in', () => {
  const ids = Array.from({ length: 16 }, (_, i) => 'p' + i);
  const br = createBracket('single', ids, { thirdPlace: true });
  const nb = reshuffle(br);
  assert.equal(nb.type, 'single');
  assert.deepEqual([...nb.players].sort(), [...ids].sort());
  assert.ok(nb.matches.some((m) => m.side === '3'));
  assert.equal(hasResults(nb), false);
  const r1 = nb.matches.find((m) => m.r === 1 && m.a !== BYE && m.b !== BYE)!;
  const done = setResult(nb, r1.id, 2, 0);
  assert.equal(hasResults(done), true);
  assert.throws(() => reshuffle(done));
  const de = reshuffle(createBracket('double', ids.slice(0, 6), { reset: true }));
  assert.equal(de.type, 'double');
  assert.equal(hasResults(de), false); // byes alone don't lock seeding
});

test('addLate keeps pairings and results; newcomer plays the lowest seed', () => {
  const ids = Array.from({ length: 16 }, (_, i) => 'p' + i);
  let br = createBracket('single', ids);
  const r1 = br.matches.filter((m) => m.r === 1);
  const pairs = r1.map((m) => [m.a, m.b].sort().join());
  const low = ids[15];
  const other = r1.find((m) => m.a !== low && m.b !== low)!;
  br = setResult(br, other.id, 2, 1);
  const nb = addLate(br, 'late');
  assert.equal(nb.players.length, 17);
  const playIn = nb.matches.filter((m) => m.r === 1 && m.a !== BYE && m.b !== BYE);
  assert.equal(playIn.length, 1);
  assert.deepEqual([playIn[0].a, playIn[0].b].sort(), [low, 'late'].sort());
  // the old round-1 pairings are round 2 now (except the lowest seed's, which waits for the play-in)
  const r2 = nb.matches.filter((m) => m.r === 2 && m.a && m.b).map((m) => [m.a, m.b].sort().join());
  for (const p of pairs.filter((p) => !p.split(',').includes(low))) assert.ok(r2.includes(p), p);
  const kept = nb.matches.find((m) => m.r === 2 && [m.a, m.b].includes(other.a) && [m.a, m.b].includes(other.b))!;
  assert.equal(kept.win ? (kept.win === 'a' ? kept.a : kept.b) : null, other.a);
  // a result on the lowest seed's old match can't be kept
  const lowM = br.matches.find((m) => m.r === 1 && (m.a === low || m.b === low))!;
  const br2 = setResult(br, lowM.id, 2, 0);
  assert.throws(() => addLate(br2, 'late'));
  assert.throws(() => addLate(br, ids[0]));
});
