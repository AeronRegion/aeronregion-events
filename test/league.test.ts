import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, defaultLeague, normalizeLeague, describeLeague, checkRoster, playoffPlan, bpwIn, seasonWeeks, buildSchedule, standings } from '../src/lib/league.ts';

test('every template survives normalizing unchanged in meaning', () => {
  for (const t of TEMPLATES) {
    const c = t.config(), n = normalizeLeague(JSON.parse(JSON.stringify(c)));
    assert.equal(n.template, c.template);
    assert.deepEqual(n.draft, c.draft); assert.deepEqual(n.caps, c.caps); assert.deepEqual(n.tiers, c.tiers); assert.deepEqual(n.season, c.season); assert.deepEqual(n.transactions, c.transactions);
    assert.ok(describeLeague(n).length > 5);
  }
});
test('Season 1 is 10 Pokémon on 110 points; Season 2 caps S/A/B at 4', () => {
  const s1 = defaultLeague('s1'), s2 = defaultLeague('s2');
  assert.equal(s1.draft.budget, 110); assert.equal(s1.draft.teamSize, 10); assert.equal(s1.tiers[1].points, 19);
  assert.deepEqual(s2.caps, [{ tiers: ['S', 'A', 'B'], max: 4 }]); assert.equal(s2.transactions.stacking, false);
});
test('garbage input is clamped', () => {
  const n = normalizeLeague({ template: 'nope', draft: { teamSize: 9999, pickSeconds: ['x', -5], order: 'weird' }, season: { bring: 9, pick: 9 }, caps: [{ tiers: ['Zed'], max: 3 }] });
  assert.equal(n.template, 'blank'); assert.equal(n.draft.teamSize, 30); assert.equal(n.draft.order, 'snake'); assert.equal(n.season.bring, 6); assert.equal(n.caps.length, 0);
});
test('roster checks: points, caps, slots', () => {
  assert.equal(checkRoster(defaultLeague('s1'), [{ tier: 'Ultra', points: 25 }, { tier: 'T1', points: 19 }]).length, 0);
  assert.equal(checkRoster(defaultLeague('s1'), Array(6).fill({ tier: 'T1', points: 19 })).length, 1);
  assert.equal(checkRoster(defaultLeague('s2'), ['S', 'A', 'B', 'B', 'A'].map((tier) => ({ tier, points: 0 }))).length, 1);
  assert.equal(checkRoster(defaultLeague('smogon-tiers'), ['OU', 'OU', 'OU', 'OU'].map((tier) => ({ tier, points: 0 }))).length, 1);
});

test('old leagues: cap/slots styles become tiers, slots become tier max, automatic approval becomes none', () => {
  const n = normalizeLeague({ template: 'blank', draft: { style: 'slots' }, tiers: [{ name: 'OU', points: null }, { name: 'UU', points: null }], slots: [{ tier: 'OU', count: 3 }], transactions: { approval: 'automatic', freeAgentsWeek: 1 } });
  assert.equal(normalizeLeague({ transactions: { approval: 'commissioner' } }).transactions.approval, 'host');
  assert.equal(n.draft.style, 'tiers'); assert.equal(n.tiers[0].max, 3); assert.equal(n.tiers[1].max, null); assert.equal(n.transactions.approval, 'none');
  assert.equal(n.transactions.freeAgency, true, 'an old league keeps free agency on');
  assert.equal(normalizeLeague({ tiers: [{ name: 'S', points: null }], caps: [{ tiers: ['S'], max: 2 }] }).tiers[0].max, 2, 'one-tier cap becomes max');
  assert.equal(normalizeLeague({ draft: { style: 'cap' } }).draft.style, 'tiers');
  assert.equal(defaultLeague('blank').transactions.freeAgency, false, 'free agency is off unless chosen');
});
test('week strip: one week can differ, 0 = week off, and the round robin grows to fit', () => {
  const s = normalizeLeague({ season: { battlesPerWeek: 2, weekBattles: { 3: 0, 4: 1, x: 5 } } }).season;
  assert.deepEqual(s.weekBattles, { 3: 0, 4: 1 });
  assert.equal(bpwIn(s, 3), 0); assert.equal(bpwIn(s, 5), 2);
  assert.equal(seasonWeeks(s, 8), 5); // 7 opponents: 2+2+0+1+2
});
test('playoff preview: seeds and byes', () => {
  assert.deepEqual(playoffPlan(4).first, [[1, 4], [2, 3]]);
  const six = playoffPlan(6); assert.equal(six.size, 8); assert.equal(six.rounds, 3); assert.deepEqual(six.first, [[1, 0], [4, 5], [2, 0], [3, 6]]);
  assert.equal(playoffPlan(0).rounds, 0);
});
test('tier max and combined limits', () => {
  const c = defaultLeague('tier-slot-mix');
  assert.equal(checkRoster(c, [{ tier: 'S', points: 0 }, { tier: 'S', points: 0 }]).length, 1);
  assert.match(describeLeague(c).find((x) => x[0] === 'Limits')![1], /at most 1 S/);
});

test('gimmicks: switches, read from the old Megas setting', () => {
  assert.deepEqual(normalizeLeague({ season: { mega: 'only' } }).season.gimmicks, { mega: true, tera: false, dynamax: false });
  assert.deepEqual(normalizeLeague({ season: { mega: 'banned' } }).season.gimmicks, { mega: false, tera: true, dynamax: false });
  assert.deepEqual(normalizeLeague({ season: { gimmicks: { dynamax: 1 } } }).season.gimmicks, { mega: false, tera: false, dynamax: true });
  assert.equal(defaultLeague('s2').season.gimmicks.tera, false);
});

test('schedule: round robin packed into weeks, everyone plays everyone once', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  const s = normalizeLeague({ season: { battlesPerWeek: 2 } }).season;
  const g = buildSchedule(ids, s, 'x');
  assert.equal(g.length, 15);
  const pairs = new Set(g.map((x) => [x.a, x.b].sort().join()));
  assert.equal(pairs.size, 15);
  assert.equal(Math.max(...g.map((x) => x.week)), 3); // 5 rounds, 2 a week
  for (let w = 1; w <= 2; w++) for (const id of ids) assert.equal(g.filter((x) => x.week === w && (x.a === id || x.b === id)).length, 2);
  assert.deepEqual(buildSchedule(ids, s, 'x'), g, 'stable');
});
test('schedule: odd teams get byes, off weeks are skipped, set weeks repeat, divisions stay apart', () => {
  const s = normalizeLeague({ season: { battlesPerWeek: 1, weekBattles: { 2: 0 } } }).season;
  const g = buildSchedule(['a', 'b', 'c', 'd', 'e'], s, 'y');
  assert.equal(g.length, 10); assert.ok(!g.some((x) => x.week === 2)); assert.equal(Math.max(...g.map((x) => x.week)), 6);
  const set = normalizeLeague({ season: { battlesPerWeek: 1, weeks: 6 } }).season;
  assert.equal(buildSchedule(['a', 'b', 'c', 'd'], set, 'z').length, 12);
  const dv = normalizeLeague({ season: { battlesPerWeek: 1, divisions: 2 } }).season;
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], gd = buildSchedule(ids, dv, 'q');
  assert.equal(gd.length, 12); // two divisions of 4: 6 games each
});
test('standings', () => {
  const games = [{ week: 1, a: 'a', b: 'b' }, { week: 1, a: 'c', b: 'd' }, { week: 2, a: 'a', b: 'c' }];
  const st = standings(['a', 'b', 'c', 'd'], games, [{ week: 1, a: 'a', b: 'b', wa: 2, wb: 1 }, { week: 2, a: 'a', b: 'c', wa: 0, wb: 2 }, { week: 1, a: 'c', b: 'd', wa: 2, wb: 0 }]);
  assert.deepEqual(st.map((x) => x.id), ['c', 'a', 'b', 'd']);
  assert.deepEqual([st[0].w, st[0].l, st[0].diff], [2, 0, 4]);
});

test('rules list never mixes tier rules into an any-Pokémon draft', () => {
  const c = normalizeLeague({ draft: { style: 'free' }, tiers: [{ name: 'A', points: null, max: 2 }], transactions: { tradeTierRange: 1 } });
  const txt = describeLeague(c).map((x) => x.join(' ')).join(' | ');
  assert.doesNotMatch(txt, /tier/i);
});
