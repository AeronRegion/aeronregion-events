import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clean, merge, safeNext } from '../src/lib/teamsync.ts';

const T = (id: string, u: number, name = id) => ({ id, u, name, fmt: 'all', mons: [] });

test('union of two devices, newer copy wins', () => {
  const r = merge({ teams: [T('a', 5, 'old'), T('b', 1)], gone: [] }, { teams: [T('a', 9, 'new'), T('c', 3)], gone: [] }, 10);
  assert.deepEqual(r.teams.map((t) => [t.id, t.name]), [['a', 'new'], ['c', 'c'], ['b', 'b']]);
});

test('stored newer copy is kept over a stale device copy', () => {
  const r = merge({ teams: [T('a', 9, 'new')], gone: [] }, { teams: [T('a', 2, 'old')], gone: [] }, 10);
  assert.equal(r.teams[0].name, 'new');
});

test('delete removes older copies, but a later edit survives', () => {
  const r = merge({ teams: [T('a', 5), T('b', 20)], gone: [] }, { teams: [], gone: [{ id: 'a', t: 10 }, { id: 'b', t: 10 }] }, 30);
  assert.deepEqual(r.teams.map((t) => t.id), ['b']);
  assert.deepEqual(r.gone, [{ id: 'a', t: 10 }]);
});

test('a device that still has a deleted team does not bring it back', () => {
  const r = merge({ teams: [], gone: [{ id: 'a', t: 10 }] }, { teams: [T('a', 5)], gone: [] }, 30);
  assert.equal(r.teams.length, 0);
});

test('clean drops junk and duplicates', () => {
  const r = clean({ teams: [T('a', 1), T('a', 2), { name: 'no id' }, null, { id: 'x'.repeat(41) }], gone: [{ id: 'z', t: 'bad' }, { id: 'y', t: 4 }] });
  assert.deepEqual(r.teams.map((t) => t.id), ['a']);
  assert.deepEqual(r.gone, [{ id: 'y', t: 4 }]);
  assert.deepEqual(clean('nope'), { teams: [], gone: [] });
});

test('sign-in only returns to this site or ARdex', () => {
  assert.equal(safeNext('/e/abc'), '/e/abc');
  assert.equal(safeNext('//evil.com'), '/');
  assert.equal(safeNext('https://dex.aeronregion.net/team/?signedin=1'), 'https://dex.aeronregion.net/team/?signedin=1');
  assert.equal(safeNext('https://evil.com/'), '/');
  assert.equal(safeNext('http://localhost:4322/team/', ['http://localhost:4322']), 'http://localhost:4322/team/');
  assert.equal(safeNext(null), '/');
});
