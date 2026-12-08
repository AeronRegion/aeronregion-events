import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, defaultLeague, normalizeLeague, describeLeague, checkRoster } from '../src/lib/league.ts';

test('every template survives normalizing unchanged in meaning', () => {
  for (const t of TEMPLATES) {
    const c = t.config(), n = normalizeLeague(JSON.parse(JSON.stringify(c)));
    assert.equal(n.template, c.template);
    assert.deepEqual(n.draft, c.draft); assert.deepEqual(n.caps, c.caps); assert.deepEqual(n.slots, c.slots); assert.deepEqual(n.transactions, c.transactions);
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
