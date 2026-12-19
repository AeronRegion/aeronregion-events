import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateReplay, spectatorLog, isProtocol, setPaste, protocolText, readableLog, uuidHex, openMatchBetween } from '../src/lib/replay.ts';

const mon = { species: 'garchomp', level: 50, nature: 'jolly', ability: 'roughskin', item: 'cobblemon:choice_scarf', moves: ['earthquake', 'swordsdance'],
  evs: { hp: 4, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 }, ivs: { hp: 31, atk: 31, def: 31, spa: 0, spd: 31, spe: 31 }, tera: 'steel', shiny: true, gender: 'male' };
const body = { id: 'b1c2d3e4-0000-1111', format: 'Doubles', startedAt: '2026-12-19T18:00:00Z', endedAt: 1797703200, winner: 'Sparklotix', result: 'Sparklotix won 4-2',
  players: [{ uuid: 'u1', name: 'Sparklotix', side: 'p1', team: [mon] }, { uuid: 'u2', name: 'HM4C', side: 'p2', team: [] }],
  log: '|player|p1|Sparklotix|\n|player|p2|HM4C|\n|turn|1\n|split|p1\n|-damage|p1a: Garchomp|150/183\n|-damage|p1a: Garchomp|82/100\n|request|{"x":1}\n|win|Sparklotix' };

test('valid upload is cleaned', () => {
  const v = validateReplay(body); assert.ok(v.ok);
  if (!v.ok) return;
  assert.equal(v.replay.endedAt, new Date(1797703200 * 1000).toISOString());
  assert.equal(v.replay.players[0].team[0].evs?.atk, 252);
  assert.equal(v.replay.event, null);
  assert.ok(validateReplay({ ...body, event: 'Color-Test', match: 'W1-1' }).ok && (validateReplay({ ...body, event: 'Color-Test' }) as any).replay.event === 'color-test');
});
test('bad uploads are refused', () => {
  assert.equal(validateReplay(null).ok, false);
  assert.equal(validateReplay({ ...body, id: '../x' }).ok, false);
  assert.equal(validateReplay({ ...body, players: [] }).ok, false);
  assert.equal(validateReplay({ ...body, players: [{ name: '', team: [] }] }).ok, false);
  assert.equal(validateReplay({ ...body, players: [{ name: 'a', team: [{ moves: [] }] }] }).ok, false);
  assert.equal(validateReplay({ ...body, log: 5 }).ok, false);
});
test('spectator log keeps the public split line and drops requests', () => {
  const v = validateReplay(body); if (!v.ok) throw 0;
  const l = spectatorLog(v.replay.log, v.replay.players);
  assert.ok(isProtocol(v.replay.log));
  assert.deepEqual(l.filter((x) => x.startsWith('|-damage')), ['|-damage|p1a: Garchomp|82/100']);
  assert.ok(!l.some((x) => x.startsWith('|request')));
  assert.equal(spectatorLog(['|turn|1'], v.replay.players)[0], '|player|p1|Sparklotix|');
});
test('Showdown paste text', () => {
  const names = { move: (s: string) => ({ earthquake: 'Earthquake', 'swordsdance': 'Swords Dance' } as any)[s.replace(/ /g, '')] ?? null, ability: (s: string) => (s === 'roughskin' ? 'Rough Skin' : null) };
  assert.equal(setPaste(mon, names), 'Garchomp (M) @ Choice Scarf\nAbility: Rough Skin\nLevel: 50\nShiny: Yes\nTera Type: Steel\nEVs: 4 HP / 252 Atk / 252 Spe\nJolly Nature\nIVs: 0 SpA\n- Earthquake\n- Swords Dance');
  assert.equal(setPaste({ species: 'vulpix', form: 'alola', moves: [] }), 'Vulpix-Alola');
});
test('readable log', () => {
  const v = validateReplay(body); if (!v.ok) throw 0;
  const t = readableLog(v.replay);
  assert.match(t, /-- Turn 1 --/); assert.match(t, /Sparklotix won the battle!/); assert.match(t, /== HM4C ==/);
  assert.equal(protocolText(['|move|p1a: Garchomp|Earthquake|p2a: Tyranitar']), "Garchomp used Earthquake on Tyranitar");
  assert.equal(readableLog({ ...v.replay, log: ['Garchomp used Earthquake'] }).trim().endsWith('Garchomp used Earthquake'), true);
});
test('pairing helpers', () => {
  assert.equal(uuidHex('069A79F4-44E9-4726-A5BE-FCA90E38AAF5'), '069a79f444e94726a5befca90e38aaf5');
  assert.equal(uuidHex('Sparklotix'), null);
  const ms = [{ id: '1', a: 'x', b: 'y', win: 'a' }, { id: '2', a: 'y', b: 'x' }, { id: '3', a: 'x', b: 'BYE' }];
  assert.equal(openMatchBetween(ms, 'x', 'y')?.id, '2');
  assert.equal(openMatchBetween(ms, 'x', 'z'), null);
  assert.equal(openMatchBetween(ms, 'x', 'x'), null);
});

import { replayVisible, scriptString, RateLimit, DROP_LINE } from '../src/lib/replay.ts';
test('event replays wait for the event to finish (hosts see them early)', () => {
  assert.equal(replayVisible(false, null, false), true); // gym league / staff-published
  assert.equal(replayVisible(true, 'live', false), false);
  assert.equal(replayVisible(true, 'closed', false), false);
  assert.equal(replayVisible(true, 'live', true), true);
  assert.equal(replayVisible(true, 'done', false), true);
  assert.equal(replayVisible(true, null, false), false); // linked event was deleted
});
test('private and HTML lines are never stored', () => {
  const v = validateReplay({ ...body, log: ['|player|p1|A|', '|raw|<img src=x onerror=alert(1)>', '|html|<b>x</b>', '|uhtml|n|<i>', '|request|{}', '|turn|1'] });
  assert.ok(v.ok); if (!v.ok) return;
  assert.deepEqual(v.replay.log, ['|player|p1|A|', '|turn|1']);
  assert.ok(DROP_LINE.test('|uhtmlchange|a|b'));
});
test('log string is safe inside <script>', () => {
  const t = '|c|a|</script><script>alert(1)</script><!-- \u2028';
  const s = scriptString(t);
  assert.ok(!s.includes('<') && !s.includes('\u2028'));
  assert.equal(JSON.parse(s), t);
});
test('rate limit', () => {
  const r = new RateLimit(2, 1000);
  assert.equal(r.take('ip', 0), true); assert.equal(r.take('ip', 1), true); assert.equal(r.take('ip', 2), false);
  assert.equal(r.take('other', 2), true); assert.equal(r.take('ip', 1001), true);
});

test('list filter SQL: signed-out never matches a creatorless event; deleted events stay hidden', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { VISIBLE_SQL } = await import('../src/lib/replay.ts');
  const d = new DatabaseSync(':memory:');
  d.exec(`CREATE TABLE events (id TEXT, slug TEXT, status TEXT, created_by TEXT); CREATE TABLE event_hosts (event_id TEXT, user_id TEXT);
    CREATE TABLE replays (id TEXT, event_slug TEXT);
    INSERT INTO events VALUES ('e1','live-nocreator','live',NULL), ('e2','live-mine','live','u1'), ('e3','done-ev','done',NULL), ('e4','live-hosted','live','u9');
    INSERT INTO event_hosts VALUES ('e4','u2');
    INSERT INTO replays VALUES ('free',NULL), ('a','live-nocreator'), ('b','live-mine'), ('c','done-ev'), ('d','deleted-ev'), ('e','live-hosted');`);
  const seen = (uid: string, role: string) => d.prepare(`SELECT r.id FROM replays r WHERE ?1 = ?1 AND ${VISIBLE_SQL} ORDER BY r.id`).all('x', uid, role).map((x: any) => x.id).join(',');
  assert.equal(seen('', ''), 'c,free');
  assert.equal(seen('u1', 'player'), 'b,c,free');
  assert.equal(seen('u2', 'host'), 'c,e,free');
  assert.equal(seen('u3', 'moderator'), 'a,b,c,d,e,free');
});
