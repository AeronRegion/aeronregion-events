import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeUrl } from '../src/lib/page.ts';

test('safeUrl keeps http(s) and site paths, drops script links', () => {
  assert.equal(safeUrl('https://docs.google.com/x'), 'https://docs.google.com/x');
  assert.equal(safeUrl('/e/abc/rules'), '/e/abc/rules');
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl(' JavaScript:alert(1)'), '');
  assert.equal(safeUrl('data:text/html,hi'), '');
  assert.equal(safeUrl('//evil.example'), '');
  assert.equal(safeUrl('not a url'), '');
  assert.equal(safeUrl(''), '');
});

import { int, cap, capLines } from '../src/lib/page.ts';
test('int clamps and falls back; cap and capLines shorten', () => {
  const f = new FormData(); f.set('a', '999999'); f.set('b', 'abc'); f.set('c', '2.9'); f.set('d', '-5');
  assert.equal(int(f, 'a', 3, 1, 12), 12);
  assert.equal(int(f, 'b', 3, 1, 12), 3);
  assert.equal(int(f, 'c', 3, 1, 12), 2);
  assert.equal(int(f, 'd', 3, 1, 12), 1);
  assert.equal(int(f, 'missing', 7, 1, 12), 7, 'a missing field keeps the default');
  assert.equal(cap('abcdef', 3), 'abc');
  assert.deepEqual(capLines(['aaaa', 'b', 'c'], 2, 2), ['aa', 'b']);
});
