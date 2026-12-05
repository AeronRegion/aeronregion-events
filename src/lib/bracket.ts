// Bracket engine: single / double elimination, Swiss (+ top cut) and round robin.
// Pure functions on a JSON object that is stored on the event row.

export type Slot = string | null; // entry id, 'BYE', or null (waiting for an earlier match)
export type Side = 'W' | 'L' | 'F' | '3' | 'S' | 'C' | 'R';
export type Match = {
  id: string; side: Side; r: number; n: number;
  a: Slot; b: Slot; sa?: number; sb?: number; win?: 'a' | 'b';
  next?: [string, 'a' | 'b']; lose?: [string, 'a' | 'b'];
  reset?: boolean;          // grand final 1: if the winners-side player wins, the reset match is skipped
};
export type Bracket = {
  type: 'single' | 'double' | 'swiss' | 'roundrobin';
  players: string[];        // seed order
  matches: Match[];
  dropped: string[];
  swissRounds?: number;
  topCut?: number;
  cutOrder?: string[];      // Swiss top cut: players in their Swiss finish order (seeds shown in the cut)
  stage: 'main' | 'cut' | 'done';
};

export const BYE = 'BYE';
const pow2 = (n: number) => { let s = 1; while (s < n) s *= 2; return Math.max(s, 2); };

/** Seed positions for a bracket of `size`: [1, 16, 8, 9, 4, 13, ...] so 1 and 2 can only meet in the final. */
export function seedOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap((s) => [s, n + 1 - s]);
  }
  return order;
}

export const shuffle = <T,>(a: T[]): T[] => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const x = new Uint32Array(1); crypto.getRandomValues(x); const j = x[0] % (i + 1); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};

/** Winners-bracket rounds for `players` (seed order). Prefix lets a top cut reuse this. */
function elimination(players: string[], side: 'W' | 'C', thirdPlace: boolean): Match[] {
  const size = pow2(players.length);
  const order = seedOrder(size);
  const rounds = Math.log2(size);
  const ms: Match[] = [];
  for (let r = 1; r <= rounds; r++) {
    const count = size >> r;
    for (let n = 0; n < count; n++) {
      const m: Match = { id: `${side}${r}-${n + 1}`, side, r, n, a: null, b: null };
      if (r === 1) { m.a = players[order[2 * n] - 1] ?? BYE; m.b = players[order[2 * n + 1] - 1] ?? BYE; }
      if (r < rounds) m.next = [`${side}${r + 1}-${(n >> 1) + 1}`, n % 2 ? 'b' : 'a'];
      ms.push(m);
    }
  }
  if (thirdPlace && rounds >= 2) {
    const semis = ms.filter((m) => m.r === rounds - 1);
    semis.forEach((m, i) => (m.lose = ['3-1', i ? 'b' : 'a']));
    ms.push({ id: '3-1', side: '3', r: rounds, n: 0, a: null, b: null });
  }
  return ms;
}

function doubleElim(players: string[], reset: boolean): Match[] {
  const ms = elimination(players, 'W', false);
  const size = pow2(players.length);
  const k = Math.log2(size);
  const get = (id: string) => ms.find((m) => m.id === id)!;
  const lb: Match[] = [];
  const L = (r: number, n: number) => `L${r}-${n + 1}`;
  const lbRounds = 2 * (k - 1);
  for (let r = 1; r <= lbRounds; r++) {
    const count = size >> (Math.ceil(r / 2) + 1);
    for (let n = 0; n < count; n++) {
      const m: Match = { id: L(r, n), side: 'L', r, n, a: null, b: null };
      if (r < lbRounds) {
        // odd rounds feed straight into the next round's 'a'; even rounds pair up
        m.next = r % 2 ? [L(r + 1, n), 'a'] : [L(r + 1, n >> 1), n % 2 ? 'b' : 'a'];
      } else m.next = ['F1', 'b'];
      lb.push(m);
    }
  }
  // Losers from the winners side
  for (const w of ms) {
    if (w.r === 1 && k > 1) w.lose = [L(1, w.n >> 1), w.n % 2 ? 'b' : 'a'];
    else if (w.r > 1) {
      const count = size >> w.r;
      // reverse order every other round so people don't rematch right away
      const n = w.r % 2 ? w.n : count - 1 - w.n;
      w.lose = [L(2 * (w.r - 1), n), 'b'];
    }
  }
  const wf = get(`W${k}-1`);
  wf.next = ['F1', 'a'];
  if (k === 1) wf.lose = ['F1', 'b'];
  const f1: Match = { id: 'F1', side: 'F', r: 1, n: 0, a: null, b: null, reset };
  const out = [...ms, ...lb, f1];
  if (reset) out.push({ id: 'F2', side: 'F', r: 2, n: 0, a: null, b: null });
  return out;
}

function roundRobin(players: string[]): Match[] {
  const p = [...players];
  if (p.length % 2) p.push(BYE);
  const n = p.length, ms: Match[] = [];
  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = p[i], b = p[n - 1 - i];
      if (a === BYE || b === BYE) continue; // sitting out this round
      ms.push({ id: `R${r + 1}-${ms.filter((m) => m.r === r + 1).length + 1}`, side: 'R', r: r + 1, n: i, a, b });
    }
    p.splice(1, 0, p.pop()!); // rotate everyone but the first
  }
  return ms;
}

export function createBracket(type: Bracket['type'], players: string[], opts: { thirdPlace?: boolean; reset?: boolean; swissRounds?: number; topCut?: number } = {}): Bracket {
  if (players.length < 2) throw new Error('Need at least 2 players.');
  const br: Bracket = { type, players, matches: [], dropped: [], stage: 'main' };
  if (type === 'single') br.matches = elimination(players, 'W', !!opts.thirdPlace);
  else if (type === 'double') br.matches = doubleElim(players, opts.reset ?? true);
  else if (type === 'roundrobin') br.matches = roundRobin(players);
  else {
    br.swissRounds = opts.swissRounds || Math.max(1, Math.ceil(Math.log2(players.length)));
    br.topCut = opts.topCut ?? 0;
    br.matches = swissPairings(br, 1);
  }
  return resolve(br);
}

/** A real (non-bye) match has a result: once true, seeding is locked. */
export const hasResults = (br: Bracket) => br.matches.some((m) => m.a !== BYE && m.b !== BYE && (m.win || m.sa != null || m.sb != null));

/** Same players and settings, new random seeds. Only before any real result. */
export function reshuffle(br: Bracket, opts: { thirdPlace?: boolean; reset?: boolean } = {}): Bracket {
  if (hasResults(br)) throw new Error('Results are already in; seeding is locked.');
  const third = br.matches.some((m) => m.side === '3');
  const reset = br.matches.some((m) => m.id === 'F2');
  const players = shuffle(br.players.filter((p) => !br.dropped.includes(p))).concat(br.players.filter((p) => br.dropped.includes(p)));
  const nb = createBracket(br.type, players, { thirdPlace: opts.thirdPlace ?? third, reset: opts.reset ?? reset, swissRounds: br.swissRounds, topCut: br.topCut });
  nb.dropped = [...br.dropped];
  return nb;
}

/**
 * Add a late player to a running elimination bracket as the new lowest seed.
 * Standard seeding nests, so every existing pairing stays the same one round later and only the
 * old lowest seed gets a play-in against the newcomer (when the size doubles). Results already
 * entered are replayed onto the new bracket; if one can't be kept, nothing changes.
 */
export function addLate(br: Bracket, id: string, opts: { thirdPlace?: boolean; reset?: boolean } = {}): Bracket {
  if (br.type !== 'single' && br.type !== 'double') throw new Error('Adding a player is only possible in single or double elimination.');
  if (br.players.includes(id)) throw new Error('That player is already in the bracket.');
  const third = br.matches.some((m) => m.side === '3');
  const reset = br.matches.some((m) => m.id === 'F2');
  let nb = createBracket(br.type, [...br.players, id], { thirdPlace: opts.thirdPlace ?? third, reset: opts.reset ?? reset });
  nb.dropped = [...br.dropped];
  const sideOrder = ['W', 'L', '3', 'F'];
  let todo = br.matches.filter((m) => m.win && m.a !== BYE && m.b !== BYE && m.a && m.b)
    .sort((x, y) => x.r - y.r || sideOrder.indexOf(x.side) - sideOrder.indexOf(y.side) || x.n - y.n);
  while (todo.length) {
    const left: Match[] = [];
    for (const o of todo) {
      const t = nb.matches.find((m) => !m.win && m.side === o.side && ((m.a === o.a && m.b === o.b) || (m.a === o.b && m.b === o.a)));
      if (!t) { left.push(o); continue; }
      nb = t.a === o.a ? setResult(nb, t.id, o.sa!, o.sb!) : setResult(nb, t.id, o.sb!, o.sa!);
    }
    if (left.length === todo.length) throw new Error('A result already entered involves the player who would now get the play-in match, so it can\'t be kept. Clear that score first.');
    todo = left;
  }
  return nb;
}

const find = (br: Bracket, id: string) => br.matches.find((m) => m.id === id);
const place = (br: Bracket, to: [string, 'a' | 'b'] | undefined, who: Slot) => { if (!to) return; const t = find(br, to[0]); if (t) t[to[1]] = who; };

/** Settle byes and move winners/losers along until nothing changes. */
export function resolve(br: Bracket): Bracket {
  for (let changed = true; changed;) {
    changed = false;
    for (const m of br.matches) {
      if (m.win || m.a == null || m.b == null) continue;
      if (m.a === BYE || m.b === BYE) { m.win = m.a === BYE && m.b !== BYE ? 'b' : 'a'; advance(br, m); changed = true; }
    }
  }
  const elim = br.matches.filter((m) => m.side !== 'S' && m.side !== 'R');
  if (br.type !== 'swiss' && br.type !== 'roundrobin' && elim.length && elim.every((m) => m.win)) br.stage = 'done';
  if (br.type === 'roundrobin' && br.matches.every((m) => m.win)) br.stage = 'done';
  if (br.type === 'swiss' && br.stage === 'cut' && br.matches.filter((m) => m.side === 'C').every((m) => m.win)) br.stage = 'done';
  return br;
}

function advance(br: Bracket, m: Match) {
  const w = m.win === 'a' ? m.a : m.b, l = m.win === 'a' ? m.b : m.a;
  if (m.reset) {
    // Grand final 1: winners-side player (a) wins -> done, no reset; else play F2.
    const f2 = find(br, 'F2');
    if (f2) { if (m.win === 'a') { f2.a = w; f2.b = BYE; } else { f2.a = m.a; f2.b = m.b; } }
    return;
  }
  place(br, m.next, w);
  place(br, m.lose, l);
}

export const winsNeeded = (bestOf: number) => Math.floor(bestOf / 2) + 1;

/** Downstream matches fed by this one (recursively), used to undo. */
function downstream(br: Bracket, m: Match): Match[] {
  const out: Match[] = [];
  const ids = [m.next?.[0], m.lose?.[0], m.reset ? 'F2' : undefined].filter(Boolean) as string[];
  for (const id of ids) { const t = find(br, id); if (t) out.push(t, ...downstream(br, t)); }
  return out;
}

/** Undo a match's result and everything it fed (later results must be byes only). */
function unwind(br: Bracket, m: Match) {
  if (!m.win) return;
  const targets: [string, 'a' | 'b'][] = [m.next, m.lose].filter(Boolean) as [string, 'a' | 'b'][];
  if (m.reset) targets.push(['F2', 'a'], ['F2', 'b']);
  for (const [id, slot] of targets) { const t = find(br, id); if (!t) continue; unwind(br, t); t[slot] = null; }
  delete m.win; delete m.sa; delete m.sb;
  if (br.stage === 'done') br.stage = br.type === 'swiss' ? (br.matches.some((x) => x.side === 'C') ? 'cut' : 'main') : 'main';
}

const playedAfter = (br: Bracket, m: Match) => downstream(br, m).filter((x) => x.win && x.a !== BYE && x.b !== BYE);

/** Record a score (host or confirmed report). Changing a result is allowed while later matches haven't been played. */
export function setResult(br: Bracket, id: string, sa: number, sb: number): Bracket {
  const m = find(br, id);
  if (!m) throw new Error('No such match.');
  if (m.a == null || m.b == null) throw new Error('This match is still waiting for its players.');
  if (m.a === BYE || m.b === BYE) throw new Error('That was a bye.');
  if (!(sa >= 0 && sb >= 0) || sa === sb) throw new Error('A match needs a winner.');
  if (m.win) {
    const later = playedAfter(br, m);
    if (later.length) throw new Error(`Later matches are already played (${later.map((x) => x.id).join(', ')}). Undo those first.`);
    unwind(br, m);
  }
  m.sa = sa; m.sb = sb; m.win = sa > sb ? 'a' : 'b';
  advance(br, m);
  return resolve(br);
}

/** Clear a result (only when nothing after it was played). */
export function clearResult(br: Bracket, id: string): Bracket {
  const m = find(br, id);
  if (!m?.win) return br;
  const later = playedAfter(br, m);
  if (later.length) throw new Error(`Later matches are already played (${later.map((x) => x.id).join(', ')}). Undo those first.`);
  unwind(br, m);
  return resolve(br);
}

// ── Swiss / round robin standings ─────────────────────────────

export type Standing = { id: string; w: number; l: number; gw: number; gl: number; opp: string[]; byes: number; omw: number; gwp: number; dropped: boolean };

export function standings(br: Bracket): Standing[] {
  const rows = new Map<string, Standing>(br.players.map((id) => [id, { id, w: 0, l: 0, gw: 0, gl: 0, opp: [], byes: 0, omw: 0, gwp: 0, dropped: br.dropped.includes(id) }]));
  for (const m of br.matches) {
    if (!m.win || (m.side !== 'S' && m.side !== 'R')) continue;
    const A = rows.get(m.a!), B = rows.get(m.b!);
    if (m.b === BYE && A) { A.w++; A.byes++; continue; }
    if (!A || !B) continue;
    A.opp.push(B.id); B.opp.push(A.id);
    A.gw += m.sa ?? 0; A.gl += m.sb ?? 0; B.gw += m.sb ?? 0; B.gl += m.sa ?? 0;
    if (m.win === 'a') { A.w++; B.l++; } else { B.w++; A.l++; }
  }
  const wp = (s: Standing) => { const played = s.w + s.l - s.byes; return played ? Math.max(0.25, (s.w - s.byes) / played) : 0.25; };
  for (const s of rows.values()) {
    s.omw = s.opp.length ? s.opp.map((o) => wp(rows.get(o)!)).reduce((x, y) => x + y, 0) / s.opp.length : 0;
    s.gwp = s.gw + s.gl ? s.gw / (s.gw + s.gl) : 0;
  }
  return [...rows.values()].sort((x, y) => Number(x.dropped) - Number(y.dropped) || y.w - x.w || y.omw - x.omw || y.gwp - x.gwp || br.players.indexOf(x.id) - br.players.indexOf(y.id));
}

/** Pairings for Swiss round r: same record first, no rematches if it can be helped, bye to the lowest player without one. */
export function swissPairings(br: Bracket, r: number): Match[] {
  const table = r === 1 ? shuffle(br.players.filter((p) => !br.dropped.includes(p))).map((id) => ({ id, w: 0, byes: 0, opp: [] as string[] }))
    : standings(br).filter((s) => !s.dropped);
  const pool = table.map((s) => s.id);
  const out: Match[] = [];
  let bye: string | null = null;
  if (pool.length % 2) {
    const cands = [...table].reverse();
    bye = (cands.find((s) => !s.byes) ?? cands[0]).id;
    pool.splice(pool.indexOf(bye), 1);
  }
  const played = (a: string, b: string) => table.find((s) => s.id === a)!.opp.includes(b);
  const pair = (left: string[], strict: boolean): [string, string][] | null => {
    if (!left.length) return [];
    const [a, ...rest] = left;
    for (let i = 0; i < rest.length; i++) {
      if (strict && played(a, rest[i])) continue;
      const sub = pair(rest.filter((_, j) => j !== i), strict);
      if (sub) return [[a, rest[i]], ...sub];
    }
    return null;
  };
  const pairs = (pool.length <= 24 ? pair(pool, true) : null) ?? greedy(pool, played) ;
  pairs.forEach(([a, b], i) => out.push({ id: `S${r}-${i + 1}`, side: 'S', r, n: i, a, b }));
  if (bye) out.push({ id: `S${r}-${pairs.length + 1}`, side: 'S', r, n: pairs.length, a: bye, b: BYE });
  return out;
}

// Big events: walk down the standings, take the first opponent not yet played.
function greedy(pool: string[], played: (a: string, b: string) => boolean): [string, string][] {
  const left = [...pool], out: [string, string][] = [];
  while (left.length) {
    const a = left.shift()!;
    let i = left.findIndex((b) => !played(a, b));
    if (i < 0) i = 0;
    out.push([a, left.splice(i, 1)[0]]);
  }
  return out;
}

export const currentRound = (br: Bracket) => Math.max(0, ...br.matches.filter((m) => m.side === 'S').map((m) => m.r));
export const roundDone = (br: Bracket, r: number) => br.matches.filter((m) => m.side === 'S' && m.r === r).every((m) => m.win);

/** Swiss: next round, or the top cut once the rounds are done. */
export function nextSwiss(br: Bracket): Bracket {
  if (br.type !== 'swiss' || br.stage !== 'main') throw new Error('Not in the Swiss rounds.');
  const r = currentRound(br);
  if (!roundDone(br, r)) throw new Error(`Round ${r} still has matches to play.`);
  if (r < (br.swissRounds ?? 0)) { br.matches.push(...swissPairings(br, r + 1)); return resolve(br); }
  const cut = Math.min(br.topCut ?? 0, br.players.length - br.dropped.length);
  if (cut >= 2) {
    const top = standings(br).filter((s) => !s.dropped).slice(0, cut).map((s) => s.id);
    br.cutOrder = top;
    br.matches.push(...elimination(top, 'C', false));
    br.stage = 'cut';
  } else br.stage = 'done';
  return resolve(br);
}

/** Final placings: [first, second, third...] where known. */
export function placings(br: Bracket): string[][] {
  const winnerOf = (m?: Match) => (m?.win ? (m.win === 'a' ? m.a : m.b) : null);
  const loserOf = (m?: Match) => (m?.win ? (m.win === 'a' ? m.b : m.a) : null);
  const real = (x: Slot) => x && x !== BYE;
  if (br.type === 'single' || (br.type === 'swiss' && br.stage !== 'main' && br.matches.some((m) => m.side === 'C'))) {
    const side = br.type === 'single' ? 'W' : 'C';
    const ms = br.matches.filter((m) => m.side === side);
    const last = Math.max(...ms.map((m) => m.r));
    const final = ms.find((m) => m.r === last);
    const out: string[][] = [];
    if (real(winnerOf(final))) out.push([winnerOf(final)!]);
    if (real(loserOf(final))) out.push([loserOf(final)!]);
    const third = br.matches.find((m) => m.side === '3');
    if (third?.win) { out.push([winnerOf(third)!]); out.push([loserOf(third)!]); }
    else out.push(ms.filter((m) => m.r === last - 1).map(loserOf).filter(real) as string[]);
    return out.filter((x) => x.length);
  }
  if (br.type === 'double') {
    const f = br.matches.find((m) => m.id === 'F2' && m.win && m.b !== BYE) ?? br.matches.find((m) => m.id === 'F1');
    const out: string[][] = [];
    if (real(winnerOf(f))) out.push([winnerOf(f)!]);
    if (real(loserOf(f))) out.push([loserOf(f)!]);
    const lbFinal = br.matches.filter((m) => m.side === 'L').sort((x, y) => y.r - x.r)[0];
    if (real(loserOf(lbFinal))) out.push([loserOf(lbFinal)!]);
    return out;
  }
  return standings(br).map((s) => [s.id]);
}
