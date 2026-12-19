// Saving and reading battle replays (runs only on the Worker). Index rows in D1; the battle itself (teams + log)
// as gzipped JSON in R2 when the REPLAYS bucket is bound, otherwise base64 in D1 (replays.data).
import { db, E, getEvent, runsEvent, type User } from './server';
import { nameKey, replayVisible, type Replay } from './replay';
import { findMon, findItem, findMove, abilities, toId } from './dex';
import type { Namer } from './replay';

let tables: Promise<void> | null = null;
export const ensureReplayTables = () => (tables ??= (async () => {
  try {
    await E.DB.prepare("CREATE TABLE IF NOT EXISTS replays (id TEXT PRIMARY KEY, format TEXT NOT NULL, started_at TEXT, ended_at TEXT, players TEXT NOT NULL, winner TEXT, result TEXT NOT NULL DEFAULT '', store TEXT NOT NULL, data TEXT, bytes INTEGER NOT NULL DEFAULT 0, event_slug TEXT, match_id TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))").run();
    await E.DB.prepare('CREATE TABLE IF NOT EXISTS replay_players (replay_id TEXT NOT NULL REFERENCES replays(id) ON DELETE CASCADE, name_key TEXT NOT NULL, ended_at TEXT, PRIMARY KEY (replay_id, name_key))').run();
    await E.DB.prepare('CREATE INDEX IF NOT EXISTS replay_players_name ON replay_players(name_key, ended_at)').run();
    await E.DB.prepare('CREATE INDEX IF NOT EXISTS replays_event ON replays(event_slug, ended_at)').run();
    await E.DB.prepare("INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0012_replays.sql')").run().catch(() => {});
  } catch { tables = null; }
})());

async function gzip(text: string): Promise<Uint8Array> {
  const cs = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(cs).arrayBuffer());
}
async function gunzip(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
const toB64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (b: string) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));

export type ReplayRow = { event_slug?: string | null; match_id?: string | null; id: string; format: string; started_at: string | null; ended_at: string | null; players: string; winner: string | null; result: string; store: string };
const r2Key = (id: string) => `replays/${id}.json.gz`;

/** Saves a replay once; a second upload with the same id changes nothing. Returns false when it already existed. */
export async function saveReplay(r: Replay): Promise<boolean> {
  await ensureReplayTables();
  if (await db().prepare('SELECT 1 FROM replays WHERE id = ?').bind(r.id).first()) return false;
  const gz = await gzip(JSON.stringify(r));
  const store = E.REPLAYS ? 'r2' : 'd1';
  const data = store === 'd1' ? toB64(gz) : null;
  if (data && data.length > 1_900_000) throw new RangeError('Replay too big to store');
  const players = JSON.stringify(r.players.map((p) => ({ name: p.name, uuid: p.uuid ?? null, side: p.side })));
  // the D1 row goes in first: a racing duplicate upload finds it and stops before writing to R2
  const res = await db().prepare('INSERT OR IGNORE INTO replays (id, format, started_at, ended_at, players, winner, result, store, data, bytes, event_slug, match_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(r.id, r.format, r.startedAt, r.endedAt, players, r.winner, r.result, store, data, gz.length, r.event ?? null, r.match ?? null).run();
  if ((res.meta?.changes ?? 0) === 0) return false;
  try {
    if (store === 'r2') await E.REPLAYS!.put(r2Key(r.id), gz, { httpMetadata: { contentType: 'application/json', contentEncoding: 'gzip' } });
    await db().batch([...new Set(r.players.map((p) => nameKey(p.name)))].map((k) => db().prepare('INSERT OR IGNORE INTO replay_players (replay_id, name_key, ended_at) VALUES (?, ?, ?)').bind(r.id, k, r.endedAt)));
  } catch (e) { await db().prepare('DELETE FROM replays WHERE id = ?').bind(r.id).run().catch(() => {}); throw e; }
  return true;
}

/** The whole battle, or null if there is no such replay. */
export async function loadReplay(id: string): Promise<Replay | null> {
  await ensureReplayTables();
  const row = await db().prepare('SELECT store, data FROM replays WHERE id = ?').bind(id).first<{ store: string; data: string | null }>();
  if (!row) return null;
  if (row.store === 'r2') {
    const obj = E.REPLAYS ? await E.REPLAYS.get(r2Key(id)) : null;
    return obj ? JSON.parse(await gunzip(await obj.arrayBuffer())) : null;
  }
  return row.data ? JSON.parse(await gunzip(fromB64(row.data))) : null;
}

/** Can this person see the replay yet? Event battles wait until the event is finished, except for the people running it. */
export async function canSeeReplay(id: string, user: User | null): Promise<boolean | null> {
  await ensureReplayTables();
  const row = await db().prepare('SELECT r.event_slug, e.status FROM replays r LEFT JOIN events e ON e.slug = r.event_slug WHERE r.id = ?').bind(id).first<{ event_slug: string | null; status: string | null }>();
  if (!row) return null;
  if (replayVisible(row.status, false)) return true;
  const ev = await getEvent(row.event_slug!);
  return replayVisible(row.status, !!ev && runsEvent(user, ev));
}
// SQL filter for lists: no event, a finished event, or one the viewer runs (?2 = user id, ?3 = role)
const VISIBLE = `(r.event_slug IS NULL OR NOT EXISTS (SELECT 1 FROM events e WHERE e.slug = r.event_slug AND e.status != 'done'
  AND ?3 NOT IN ('admin', 'moderator') AND COALESCE(e.created_by, '') != ?2 AND NOT EXISTS (SELECT 1 FROM event_hosts h WHERE h.event_id = e.id AND h.user_id = ?2)))`;

export const PAGE = 25;
/** A player's battles, newest first. */
export async function replaysOf(name: string, page: number, user: User | null): Promise<{ rows: ReplayRow[]; more: boolean }> {
  await ensureReplayTables();
  const rows = (await db().prepare(`SELECT r.id, r.format, r.started_at, r.ended_at, r.players, r.winner, r.result, r.store, r.event_slug, r.match_id FROM replay_players p JOIN replays r ON r.id = p.replay_id
    WHERE p.name_key = ?1 AND ${VISIBLE} ORDER BY p.ended_at DESC, r.created_at DESC LIMIT ?4 OFFSET ?5`).bind(nameKey(name), user?.id ?? '', user?.role ?? '', PAGE + 1, page * PAGE).all<ReplayRow>()).results;
  return { rows: rows.slice(0, PAGE), more: rows.length > PAGE };
}

/** An event's battles, newest first. */
export async function replaysOfEvent(slug: string, limit = 200): Promise<ReplayRow[]> {
  await ensureReplayTables();
  return (await db().prepare('SELECT id, format, started_at, ended_at, players, winner, result, store, event_slug, match_id FROM replays WHERE event_slug = ? ORDER BY ended_at DESC, created_at DESC LIMIT ?').bind(slug, limit).all<ReplayRow>()).results;
}

/** Staff unpublish: removes the replay everywhere. Returns false if there was none. */
export async function deleteReplay(id: string): Promise<boolean> {
  await ensureReplayTables();
  const row = await db().prepare('SELECT store FROM replays WHERE id = ?').bind(id).first<{ store: string }>();
  if (!row) return false;
  if (row.store === 'r2' && E.REPLAYS) await E.REPLAYS.delete(r2Key(id));
  await db().batch([db().prepare('DELETE FROM replay_players WHERE replay_id = ?').bind(id), db().prepare('DELETE FROM replays WHERE id = ?').bind(id)]);
  return true;
}

// Names as the dex spells them ("swordsdance" -> "Swords Dance"); unknown names fall back to title case in replay.ts.
const abilityIds = new Map(abilities.map((a) => [toId(a), a]));
export const dexNamer: Namer = {
  mon: (s) => findMon(s)?.n ?? null,
  item: (s) => findItem(s),
  move: (s) => findMove(s),
  ability: (s) => abilityIds.get(toId(s)) ?? null,
};

/** Constant-time compare for the upload token. */
export function tokenOk(header: string | null, secret: string) {
  const got = (header ?? '').replace(/^Bearer\s+/i, '');
  const a = new TextEncoder().encode(got), b = new TextEncoder().encode(secret);
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i];
  return diff === 0 && b.length > 0;
}
