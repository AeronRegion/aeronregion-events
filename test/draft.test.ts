import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaultLeague } from '../src/lib/league.ts';
import { emptyDraft, normalizeDraft, buildOrder, slotAt, startDraft, makePick, undoPick, suggestChange, resolveSuggestion, addTeam, removeTeam, renameTeam, setBoard, parseBoard, boardText, secondsLeft, pointsUsed, resetDraft, type DraftState, type Result } from '../src/lib/draft.ts';

const file = JSON.parse(readFileSync(new URL('../src/data/league/s1-tiers.json', import.meta.url), 'utf8'));
const ok = (r: Result): DraftState => { assert.ok(r.ok, r.ok ? '' : r.errors.join(' | ')); return (r as { state: DraftState }).state; };
const now = new Date('2026-12-09T12:00:00Z');
const s1 = () => defaultLeague('s1');
const withTeams = (cfg = s1(), n = 3) => { let s = emptyDraft(cfg, file); for (let i = 1; i <= n; i++) s = ok(addTeam(s, `Team ${i}`, `Coach ${i}`, `t${i}`)); return s; };

test('Season 1 board loads from the tier file, "-" placeholders dropped, other leagues start empty', () => {
  const b = emptyDraft(s1(), file).board;
  assert.equal(b.length, 17); assert.equal(b[0].tier, 'Ultra'); assert.ok(b[0].mons.includes('BM Ursaluna'));
  assert.ok(!b.some((t) => t.mons.includes('-')));
  const s2 = emptyDraft(defaultLeague('s2'), file).board;
  assert.deepEqual(s2.map((t) => t.tier), ['S', 'A', 'B', 'C', 'D']); assert.ok(s2.every((t) => !t.mons.length));
});
test('snake order reverses odd rounds; linear repeats; random keeps every team once per round', () => {
  const cfg = s1();
  const o = buildOrder(cfg, ['a', 'b', 'c']);
  assert.deepEqual(o[0], ['a', 'b', 'c']); assert.deepEqual(o[1], ['c', 'b', 'a']); assert.deepEqual(o[2], ['a', 'b', 'c']); assert.equal(o.length, 10);
  cfg.draft.order = 'linear'; assert.deepEqual(buildOrder(cfg, ['a', 'b'])[1], ['a', 'b']);
  cfg.draft.order = 'random'; for (const r of buildOrder(cfg, ['a', 'b', 'c', 'd'])) assert.deepEqual([...r].sort(), ['a', 'b', 'c', 'd']);
});
test('start needs 2 teams and a board; picks follow the snake and fill the clock', () => {
  const cfg = s1();
  assert.equal(startDraft(emptyDraft(cfg, file), cfg).ok, false);
  let s = ok(startDraft(withTeams(cfg), cfg, now));
  assert.equal(s.status, 'live'); assert.equal(slotAt(s, 0)!.team, 't1');
  assert.equal(s.clock.seconds, 420); assert.equal(secondsLeft(s, now), 420);
  s = ok(makePick(s, cfg, 'amoonguss', 'Grant', {}, now));
  assert.equal(s.picks[0].mon, 'Amoonguss'); assert.equal(s.picks[0].tier, 'Tier 1'); assert.equal(s.picks[0].points, 19);
  s = ok(makePick(s, cfg, 'Incineroar', 'Grant', {}, now)); s = ok(makePick(s, cfg, 'Rillaboom', 'Grant', {}, now));
  assert.deepEqual(s.picks.map((p) => p.team), ['t1', 't2', 't3']);
  assert.equal(slotAt(s, 3)!.team, 't3'); // snake: round 2 starts with the last team
  assert.equal(s.clock.seconds, 240); // later rounds use the second clock
});
test('picks are validated: unknown Pokémon and duplicates', () => {
  const cfg = s1(); let s = ok(startDraft(withTeams(cfg, 2), cfg, now));
  assert.equal(makePick(s, cfg, 'Missingno', 'g').ok, false);
  s = ok(makePick(s, cfg, 'Amoonguss', 'g', {}, now));
  assert.equal(makePick(s, cfg, 'Amoonguss', 'g').ok, false);
});
test('points budget blocks a pick that goes over; override allows it and is recorded', () => {
  const cfg = { ...s1(), draft: { ...s1().draft, budget: 30 } };
  let s = ok(startDraft(withTeams(cfg, 2), cfg, now));
  s = ok(makePick(s, cfg, 'Eternal Floette', 'g', {}, now)); // t1 25
  s = ok(makePick(s, cfg, 'Amoonguss', 'g', {}, now));        // t2 19
  const r = makePick(s, cfg, 'Incineroar', 'g', {}, now);     // t2 again (snake) 19+19=38 > 30
  assert.equal(r.ok, false); assert.match((r as { errors: string[] }).errors[0], /38 points/);
  const o = ok(makePick(s, cfg, 'Incineroar', 'g', { override: true }, now));
  assert.equal(o.picks[2].override, true); assert.equal(pointsUsed(o, 't2'), 38);
});
test('caps work for Season 2 boards', () => {
  const cfg = defaultLeague('s2'); cfg.draft.teamSize = 6;
  let s = withTeams(cfg, 2);
  s = ok(setBoard(s, cfg, 'S: A1, A2, A3\nA: B1, B2\nB: C1, C2\nC: D1, D2, D3, D4'));
  s = ok(startDraft(s, cfg, now));
  for (const m of ['A1', 'D1', 'D2']) s = ok(makePick(s, cfg, m, 'g', {}, now));
  assert.deepEqual(s.picks.map((p) => p.team), ['t1', 't2', 't2']);
  const capped = { ...cfg, caps: [{ tiers: ['S', 'A', 'B'], max: 1 }] };
  const r = makePick(s, capped, 'A2', 'g', {}, now); // t1 already has A1
  assert.equal(r.ok, false); assert.match((r as { errors: string[] }).errors[0], /At most 1 Pokémon from S\/A\/B/);
  assert.ok(makePick(s, capped, 'D3', 'g', {}, now).ok);
});
test('undo returns to the previous pick and reopens a finished draft', () => {
  const cfg = { ...s1(), draft: { ...s1().draft, teamSize: 1 } };
  let s = ok(startDraft(withTeams(cfg, 2), cfg, now));
  s = ok(makePick(s, cfg, 'Amoonguss', 'g', {}, now)); s = ok(makePick(s, cfg, 'Incineroar', 'g', {}, now));
  assert.equal(s.status, 'done'); assert.equal(s.clock.deadline, null);
  s = ok(undoPick(s, cfg, now)); assert.equal(s.status, 'live'); assert.equal(s.picks.length, 1); assert.equal(slotAt(s, 1)!.team, 't2');
  assert.equal(undoPick({ ...s, picks: [] }, cfg).ok, false);
});
test('suggest a change: checked, then applied or dismissed', () => {
  const cfg = s1(); let s = ok(startDraft(withTeams(cfg, 2), cfg, now));
  s = ok(makePick(s, cfg, 'Amoonguss', 'g', {}, now)); s = ok(makePick(s, cfg, 'Incineroar', 'g', {}, now));
  assert.equal(suggestChange(s, cfg, 1, 'Incineroar', '', 'g', 'x').ok, false); // taken
  assert.equal(suggestChange(s, cfg, 9, 'Rillaboom', '', 'g', 'x').ok, false);  // no such pick
  s = ok(suggestChange(s, cfg, 1, 'Rillaboom', 'better with Incineroar', 'g', 'x1', now));
  assert.equal(s.suggestions[0].status, 'open'); assert.equal(s.picks[0].mon, 'Amoonguss'); // nothing changes until applied
  const a = ok(resolveSuggestion(s, cfg, 'x1', true)); assert.equal(a.picks[0].mon, 'Rillaboom'); assert.equal(a.suggestions[0].status, 'applied');
  const d = ok(resolveSuggestion(s, cfg, 'x1', false)); assert.equal(d.picks[0].mon, 'Amoonguss'); assert.equal(d.suggestions[0].status, 'dismissed');
  assert.equal(resolveSuggestion(a, cfg, 'x1', true).ok, false); // already closed
  // someone else takes the suggested mon before it is applied -> refused
  const taken = ok(makePick(s, cfg, 'Rillaboom', 'g', {}, now)); assert.equal(resolveSuggestion(taken, cfg, 'x1', true).ok, false);
});
test('teams: add/remove only in setup, names unique, rename any time', () => {
  const cfg = s1(); let s = withTeams(cfg, 2);
  assert.equal(addTeam(s, 'team 1', '', 'z').ok, false); assert.equal(addTeam(s, '  ', '', 'z').ok, false);
  s = ok(startDraft(s, cfg, now));
  assert.equal(addTeam(s, 'Late', '', 'z').ok, false); assert.equal(removeTeam(s, 't1').ok, false);
  s = ok(renameTeam(s, 't1', 'Renamed', 'New coach')); assert.equal(s.teams[0].name, 'Renamed');
  assert.equal(renameTeam(s, 't1', 'team 2', '').ok, false);
  assert.equal(resetDraft(s).status, 'setup');
});
test('board text round-trips; unknown tiers and repeated Pokémon are reported; picked Pokémon cannot leave their tier', () => {
  const cfg = defaultLeague('s2');
  const p = parseBoard('S: A, B\nZed: C\nA: b, D', cfg);
  assert.equal(p.errors.length, 2); assert.deepEqual(p.board[0].mons, ['A', 'B']); assert.deepEqual(p.board[1].mons, ['D']);
  assert.deepEqual(parseBoard(boardText(p.board), cfg).board, p.board);
  let s = ok(setBoard(withTeams(cfg, 2), cfg, 'S: A, B, C'));
  s = ok(startDraft(s, cfg, now)); s = ok(makePick(s, cfg, 'A', 'g', {}, now));
  assert.equal(setBoard(s, cfg, 'B: A\nS: B, C').ok, false); assert.ok(setBoard(s, cfg, 'S: A, B, C, D').ok);
});
test('stored garbage is normalized', () => {
  const cfg = s1(); const n = normalizeDraft({ status: 'bogus', teams: [{ id: 'a', name: '  X  ' }, { name: 'no id' }], picks: 'x', board: [{ tier: 'Nope', mons: ['Z'] }] }, cfg, file);
  assert.equal(n.status, 'setup'); assert.equal(n.teams.length, 1); assert.equal(n.teams[0].name, 'X'); assert.deepEqual(n.picks, []); assert.equal(n.board.length, 17);
  assert.equal(normalizeDraft(null, cfg, file).teams.length, 0);
});
