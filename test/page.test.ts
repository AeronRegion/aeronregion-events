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
