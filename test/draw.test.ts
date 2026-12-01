import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roll } from '../src/lib/draw.ts';
import { PRESETS } from '../src/lib/rules.ts';

test('never-paired letters are never drawn together', () => {
  const r = PRESETS.alphabet.rules().draw;
  r.pool = ['Q', 'U', 'A']; // small pool so Q and U come up often
  for (let i = 0; i < 300; i++) {
    const st = roll(r, []);
    assert.ok(!(st.drawn.includes('Q') && st.drawn.includes('U')), `drew ${st.drawn}`);
  }
});

test('a pool that can only be filled by a never-pair fails cleanly', () => {
  const r = { ...PRESETS.alphabet.rules().draw, pool: ['Q', 'U'] };
  assert.throws(() => roll(r, []));
});
