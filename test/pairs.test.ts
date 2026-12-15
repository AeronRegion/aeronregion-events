import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pairOf, partnerOf, invitesFor, invitesFrom, inviteProblem, inviteKind, acceptProblem, staleAfterAccept, canDrop, hostPairProblem, competitors, unpaired, competitorOf, bracketLabels, type Pair } from '../src/lib/pairs.ts';
import { createBracket, setResult, placings, standings, nextSwiss, BYE } from '../src/lib/bracket.ts';
import { normalizeRules, formatLabel, isMulti } from '../src/lib/rules.ts';

const E = ['e1', 'e2', 'e3', 'e4', 'e5'];
const members = E.map((id, i) => ({ id, ign: `P${i + 1}`, draw: [String.fromCharCode(65 + i)] }));

test('invite rules', () => {
  const pairs: Pair[] = [{ id: 'x', a: 'e1', b: 'e2', status: 'pending' }];
  assert.equal(inviteProblem(pairs, 'e1', 'e1', E), "You can't team up with yourself.");
  assert.equal(inviteProblem(pairs, 'e1', 'e2', E), 'You already invited that player.');
  assert.equal(inviteProblem(pairs, 'e1', 'e9', E), 'That player has not signed up for this event.');
  assert.equal(inviteProblem(pairs, 'e9', 'e1', E), 'Sign up for this event first.');
  assert.equal(inviteProblem(pairs, 'e1', 'e3', E), null); // more than one open invite is fine
  assert.deepEqual(invitesFor(pairs, 'e2').map((p) => p.id), ['x']);
  assert.deepEqual(invitesFrom(pairs, 'e1').map((p) => p.id), ['x']);
  // e2 inviting e1 back accepts the open invite
  const k = inviteKind(pairs, 'e2', 'e1');
  assert.equal(k.kind, 'accept');
  assert.equal(inviteKind(pairs, 'e3', 'e1').kind, 'invite');
});

test('accept, stale invites, leave', () => {
  const pairs: Pair[] = [
    { id: 'x', a: 'e1', b: 'e2', status: 'pending' },
    { id: 'y', a: 'e3', b: 'e2', status: 'pending' },
    { id: 'z', a: 'e1', b: 'e4', status: 'pending' },
    { id: 'w', a: 'e4', b: 'e5', status: 'pending' },
  ];
  assert.equal(acceptProblem(pairs, 'x', 'e1'), 'That invite is not for you.');
  assert.equal(acceptProblem(pairs, 'nope', 'e2'), 'That invite is gone.');
  assert.equal(acceptProblem(pairs, 'x', 'e2'), null);
  const acc = { ...pairs[0], status: 'accepted' as const };
  assert.deepEqual(staleAfterAccept(pairs, acc).sort(), ['y', 'z']); // w doesn't involve e1/e2
  const after: Pair[] = [acc, pairs[3]];
  assert.equal(pairOf(after, 'e2')?.id, 'x');
  assert.equal(partnerOf(after, 'e2'), 'e1');
  assert.equal(partnerOf(after, 'e3'), null);
  assert.equal(inviteProblem(after, 'e3', 'e1', E), 'That player already has a partner.');
  assert.equal(inviteProblem(after, 'e1', 'e3', E), 'You already have a partner. Leave your pair first.');
  assert.equal(acceptProblem([...after, { id: 'v', a: 'e1', b: 'e3', status: 'pending' }], 'v', 'e3'), 'That player already found a partner.');
  assert.ok(canDrop(after, 'x', 'e1') && canDrop(after, 'x', 'e2'));
  assert.ok(!canDrop(after, 'x', 'e3'));
  assert.deepEqual(unpaired(after, members).map((m) => m.id), ['e3', 'e4', 'e5']);
});

test('host pairing override', () => {
  const pairs: Pair[] = [{ id: 'x', a: 'e1', b: 'e2', status: 'accepted' }];
  assert.equal(hostPairProblem(pairs, 'e3', 'e3', E), 'Pick two different players.');
  assert.equal(hostPairProblem(pairs, 'e1', 'e3', E), 'One of them already has a partner. Unpair them first.');
  assert.equal(hostPairProblem(pairs, 'e3', 'e4', E), null);
});

test('pairs become bracket competitors named "A & B"', () => {
  const pairs: Pair[] = [
    { id: 'x', a: 'e1', b: 'e2', status: 'accepted' },
    { id: 'y', a: 'e4', b: 'e3', status: 'accepted' },
    { id: 'z', a: 'e5', b: 'e1', status: 'pending' },
  ];
  const c = competitors(pairs, members);
  assert.deepEqual(c.map((x) => x.id), ['e1', 'e4']);
  assert.deepEqual(c.map((x) => x.name), ['P1 & P2', 'P4 & P3']);
  assert.equal(competitorOf(pairs, 'e3', true), 'e4');
  assert.equal(competitorOf(pairs, 'e5', true), null);
  assert.equal(competitorOf(pairs, 'e5', false), 'e5');
  const l = bracketLabels(pairs, members);
  assert.deepEqual(l.draws.e4, ['D', 'C']);
  assert.deepEqual(l.team.e1, ['e1', 'e2']);
});

test('pair brackets: elimination and Swiss run on pair ids', () => {
  const pairs: Pair[] = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, a: `a${i}`, b: `b${i}`, status: 'accepted' as const }));
  const ms = pairs.flatMap((p) => [{ id: p.a, ign: `${p.a}x` }, { id: p.b, ign: `${p.b}x` }]);
  const ids = competitors(pairs, ms).map((c) => c.id);
  let br = createBracket('single', ids);
  assert.deepEqual([...br.players].sort(), ids.slice().sort());
  for (let guard = 0; guard < 20; guard++) {
    const m = br.matches.find((x) => !x.win && x.a && x.b && x.a !== BYE && x.b !== BYE);
    if (!m) break;
    br = setResult(br, m.id, 2, 0);
  }
  assert.equal(br.stage, 'done');
  assert.ok(ids.includes(placings(br)[0][0]));
  let sw = createBracket('swiss', ids, { swissRounds: 3 });
  for (let r = 0; r < 3; r++) {
    for (const m of sw.matches.filter((x) => !x.win && x.a && x.b && x.a !== BYE && x.b !== BYE)) sw = setResult(sw, m.id, 2, 1);
    if (r < 2) sw = nextSwiss(sw);
  }
  assert.equal(standings(sw).length, 6);
});

test('Multi battle style', () => {
  const r = normalizeRules({ style: 'multi', bring: '6p4' });
  assert.ok(isMulti(r));
  assert.equal(formatLabel(r), 'Multi (pairs), 4 each (8 per side)');
  assert.ok(!isMulti(normalizeRules({})));
});
