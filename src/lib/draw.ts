// Draws run on the server with crypto randomness and are saved, so nobody can reroll.
import type { DrawRules } from './rules.ts';

export type DrawState = {
  drawn: string[];        // what came out of the wheel
  kept: string[];         // what the player keeps (== drawn when keep == count)
  redrawn?: { from: string; to: string };
  at: string;             // ISO time of the draw
  stage: 'pick' | 'redraw' | 'done';
  revealed?: number;      // how many of `drawn` the player has opened so far (one click each); missing = all
};

/** All drawn entries have been opened (old draws have no counter). */
export const fullyRevealed = (st: DrawState | null | undefined) => !!st && (st.revealed ?? st.drawn.length) >= st.drawn.length;

const randInt = (n: number) => {
  const a = new Uint32Array(1);
  const lim = Math.floor(0x100000000 / n) * n; // no modulo bias
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
};

/** What's left on the wheel: the pool minus anything other players already kept (only when unique). */
export const available = (r: DrawRules, takenByOthers: string[]) => r.pool.filter((x) => !r.unique || !takenByOthers.includes(x));

/** Draws `count` different entries. */
export function roll(r: DrawRules, takenByOthers: string[]): DrawState {
  const left = [...available(r, takenByOthers)];
  if (left.length < r.count) throw new Error('Not enough left in the pool to draw.');
  const drawn: string[] = [];
  for (let i = 0; i < r.count; i++) {
    if (!left.length) throw new Error('Not enough left in the pool to draw.');
    const x = left.splice(randInt(left.length), 1)[0];
    drawn.push(x);
    // Never-paired letters (e.g. Q and U): once one is drawn, its partners are off the wheel for this draw
    const partners = new Set((r.neverPair ?? []).filter((set) => set.includes(x)).flat());
    for (let j = left.length - 1; j >= 0; j--) if (partners.has(left[j])) left.splice(j, 1);
  }
  const st: DrawState = { drawn, kept: [], at: new Date().toISOString(), stage: 'pick', revealed: 1 };
  if (canRedraw(r, drawn)) st.stage = 'redraw';
  else if (r.keep >= r.count) { st.kept = [...drawn]; st.stage = 'done'; }
  return st;
}

/** True when the draw holds all of a redraw set (e.g. both U and Q). */
export const canRedraw = (r: DrawRules, drawn: string[]) => r.redraw.some((set) => set.length && set.every((x) => drawn.includes(x)));

/** Swap one drawn entry for a new one (not already drawn, not taken when unique). */
export function redraw(r: DrawRules, st: DrawState, which: string | null, takenByOthers: string[]): DrawState {
  if (st.stage !== 'redraw') throw new Error('No redraw available.');
  let drawn = [...st.drawn];
  let redrawn: DrawState['redrawn'];
  if (which) {
    if (!drawn.includes(which) || !r.redraw.some((s) => s.includes(which))) throw new Error('That one can\'t be redrawn.');
    // Never land on another entry of the same redraw set (no U -> Q).
    const block = new Set(r.redraw.filter((s) => s.includes(which)).flat());
    const left = available(r, takenByOthers).filter((x) => !drawn.includes(x) && !block.has(x));
    if (!left.length) throw new Error('Nothing left to redraw into.');
    const to = left[randInt(left.length)];
    drawn = drawn.map((x) => (x === which ? to : x));
    redrawn = { from: which, to };
  }
  const next: DrawState = { ...st, drawn, redrawn, stage: r.keep >= r.count ? 'done' : 'pick' };
  if (next.stage === 'done') next.kept = [...drawn];
  return next;
}

/** Keep `keep` of the drawn entries (monotype draft: pick 1 of 2). */
export function pick(r: DrawRules, st: DrawState, chosen: string[], takenByOthers: string[]): DrawState {
  if (st.stage !== 'pick') throw new Error('Nothing to pick.');
  const uniq = [...new Set(chosen)];
  if (uniq.length !== r.keep || !uniq.every((x) => st.drawn.includes(x))) throw new Error(`Pick ${r.keep} of what you drew.`);
  if (r.unique && uniq.some((x) => takenByOthers.includes(x))) throw new Error('Someone took that one while you were choosing. Ask the host for a redraw.');
  return { ...st, kept: uniq, stage: 'done' };
}

/** What the browser may see: only the opened entries (the rest stay on the server until their click). */
export const publicDraw = (st: DrawState | null | undefined): DrawState | null => {
  if (!st) return null;
  if (fullyRevealed(st)) return st;
  const n = st.revealed ?? st.drawn.length;
  return { ...st, drawn: st.drawn.slice(0, n), kept: [], stage: 'pick', redrawn: undefined };
};
