import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phase, acceptTimes, COUNTDOWN_MS, type RoomMatch } from '../src/lib/roomflow.ts';

const base = (o: Partial<RoomMatch> = {}): RoomMatch => ({ id: 1, a: 'a', b: 'b', status: 'live', created_at: 0, reveal_at: null, reveal_until: null, a_ready: 0, b_ready: 0, a_done: 0, b_done: 0, revealed_note: 0, ...o });

test('countdown, reveal, battle, over', () => {
  const t = acceptTimes(1000, 180);
  const m = base(t);
  assert.equal(phase(m, 1000), 'countdown');
  assert.equal(phase(m, 1000 + COUNTDOWN_MS), 'reveal');
  assert.equal(phase(m, 1000 + COUNTDOWN_MS + 180_000), 'battle');
  assert.equal(phase({ ...m, a_ready: 1, b_ready: 1 }, 1000 + COUNTDOWN_MS + 5), 'battle', 'both ready ends the reveal early');
  assert.equal(phase({ ...m, a_ready: 1 }, 1000 + COUNTDOWN_MS + 5), 'reveal', 'one ready is not enough');
  assert.equal(phase({ ...m, a_done: 1, b_done: 1 }, 1e9), 'over');
  assert.equal(phase(base({ status: 'pending' }), 5), 'pending');
  assert.equal(phase(base({ status: 'declined' }), 5), 'over');
});
