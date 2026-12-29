// Database, sessions and permissions (runs only on the Worker).
import { env } from 'cloudflare:workers';
import { normalizeRules, type Rules } from './rules.ts';
import { normalizeLeague, type LeagueConfig } from './league.ts';
import { normalizeDraft, emptyDraft, type DraftState, type TierFile } from './draft.ts';
import s1Tiers from '../data/league/s1-tiers.json';
import type { Bracket } from './bracket.ts';
import type { DrawState } from './draw.ts';
import { checkTeam, type PokeSet } from './team.ts';
import type { Pair } from './pairs.ts';

export type Env = {
  DB: D1Database; SITE_URL: string; ADMIN_DISCORD_IDS: string; ADMIN_EMAILS: string; DEX_ADMIN_USERS?: string;
  DISCORD_CLIENT_ID?: string; DISCORD_CLIENT_SECRET?: string; GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string;
  DEV_LOGIN?: string;
  REPLAY_UPLOAD_TOKEN?: string; REPLAYS?: R2Bucket; // battle replays (lib/replaystore.ts); REPLAYS is optional
};
export const E = env as unknown as Env;
export const db = () => E.DB;

// Migration 0007 (Draft League columns) applies itself the first time the site runs, so deploys never wait on a manual step.
// It also records the migration so `npm run deploy` skips it. Safe to run twice; each isolate checks once.
let leagueCols: Promise<void> | null = null;
export const ensureLeagueColumns = () => (leagueCols ??= (async () => {
  try {
    const cols = (await E.DB.prepare('PRAGMA table_info(events)').all<{ name: string }>()).results.map((c) => c.name);
    if (!cols.includes('approval')) {
      // Migration 0009 (event approval): hosts' events wait for an admin or moderator before sign-ups open. Events already out of draft count as approved.
      await E.DB.prepare('ALTER TABLE events ADD COLUMN approval TEXT').run();
      await E.DB.prepare("UPDATE events SET approval = 'approved' WHERE status != 'draft'").run();
      await E.DB.prepare("INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0009_event_approval.sql')").run().catch(() => {});
    }
    if (cols.includes('kind') && cols.includes('league_json')) return;
    if (!cols.includes('kind')) await E.DB.prepare("ALTER TABLE events ADD COLUMN kind TEXT NOT NULL DEFAULT 'tournament'").run();
    if (!cols.includes('league_json')) await E.DB.prepare('ALTER TABLE events ADD COLUMN league_json TEXT').run();
    await E.DB.prepare("INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0007_draft_league.sql')").run().catch(() => {});
  } catch { leagueCols = null; } // try again on the next request
})());

// Migration 0008 (draft room table) applies itself the first time a draft page opens, same idea as above; recorded so `npm run deploy` skips it.
let draftTable: Promise<void> | null = null;
export const ensureDraftTable = () => (draftTable ??= (async () => {
  try {
    await E.DB.prepare("CREATE TABLE IF NOT EXISTS league_drafts (event_id TEXT PRIMARY KEY, state_json TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime('now')))").run();
    await E.DB.prepare("INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0008_draft_room.sql')").run().catch(() => {});
  } catch { draftTable = null; }
})());

// Migration 0010 (Multi Battle pairs) applies itself the first time a multi page needs it, same idea as above; recorded so `npm run deploy` skips it.
let pairsTable: Promise<void> | null = null;
export const ensurePairsTable = () => (pairsTable ??= (async () => {
  try {
    await E.DB.prepare("CREATE TABLE IF NOT EXISTS pairs (id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE, a TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE, b TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT (datetime('now')))").run();
    await E.DB.prepare('CREATE INDEX IF NOT EXISTS pairs_event ON pairs(event_id)').run();
    await E.DB.prepare("INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0010_pairs.sql')").run().catch(() => {});
  } catch { pairsTable = null; }
})());
/** Every pair and open invite of an event, oldest first. */
export async function getPairs(eventId: string): Promise<Pair[]> {
  await ensurePairsTable();
  return (await db().prepare('SELECT id, a, b, status FROM pairs WHERE event_id = ? ORDER BY created_at, rowid').bind(eventId).all<Pair>()).results;
}
/** A player left the event or was removed: their invites and pair go too. */
export async function dropPairsOf(eventId: string, entryId: string) {
  await ensurePairsTable();
  await db().prepare('DELETE FROM pairs WHERE event_id = ? AND (a = ? OR b = ?)').bind(eventId, entryId, entryId).run();
}

export type User = { id: string; name: string; avatar: string | null; discord_id: string | null; google_id: string | null; email: string | null; ign: string | null; nickname?: string | null; role: 'player' | 'host' | 'moderator' | 'admin' };
export type EventRow = {
  id: string; slug: string; name: string; description: string; rewards: string; rules_url: string; private_note: string; rules_json: string;
  status: 'draft' | 'open' | 'closed' | 'live' | 'done'; starts_at: string | null; reg_closes_at: string | null;
  bracket_json: string | null; bracket_version: number; created_by: string | null;
  kind?: 'tournament' | 'draft-league'; league_json?: string | null; // absent until migration 0007 has run
  approval?: 'pending' | 'approved' | null; // migration 0009: null = never asked, pending = waiting for an admin or moderator
};
export type Ev = EventRow & { rules: Rules; bracket: Bracket | null; hosts: string[]; isLeague: boolean; league: LeagueConfig | null };
export type Entry = { id: string; event_id: string; user_id: string; ign: string; nick?: string | null; draw: DrawState | null; team_text: string | null; sets: PokeSet[] | null; errors: string[] | null; submitted_at: string | null; avatar?: string | null; name?: string };

export const uid = () => crypto.randomUUID();
export const shortId = (n = 8) => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; const b = new Uint8Array(n); crypto.getRandomValues(b); return [...b].map((x) => a[x % a.length]).join(''); };
export const sha256 = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

// ── Sessions ──────────────────────────────────────────────────
export const SESSION_COOKIE = 'ev_session';
const SESSION_DAYS = 60;

export async function createSession(userId: string) {
  const token = shortId(40);
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  await db().prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), userId, expires).run();
  return { token, expires };
}
export async function userFromToken(token: string | undefined): Promise<User | null> {
  if (!token) return null;
  return db().prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?').bind(await sha256(token), new Date().toISOString()).first<User>();
}
export async function endSession(token: string | undefined) {
  if (token) await db().prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
}

const list = (s: string | undefined) => (s ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
/** Accounts named in ADMIN_DISCORD_IDS / ADMIN_EMAILS are always admin. */
export const bootstrapRole = (discordId: string | null, email: string | null) =>
  (discordId && list(E.ADMIN_DISCORD_IDS).includes(discordId.toLowerCase())) || (email && list(E.ADMIN_EMAILS).includes(email.toLowerCase())) ? 'admin' : null;

/** Find or create the account for a provider login; links to `current` when already signed in. */
export async function upsertUser(p: { provider: 'discord' | 'google'; pid: string; name: string; avatar: string | null; email: string | null }, current: User | null): Promise<User> {
  const col = p.provider === 'discord' ? 'discord_id' : 'google_id';
  let user = await db().prepare(`SELECT * FROM users WHERE ${col} = ?`).bind(p.pid).first<User>();
  if (!user && current) {
    await db().prepare(`UPDATE users SET ${col} = ?, email = COALESCE(email, ?) WHERE id = ?`).bind(p.pid, p.email, current.id).run();
    user = { ...current, [col]: p.pid } as User;
  }
  if (!user) {
    const id = uid();
    await db().prepare(`INSERT INTO users (id, name, avatar, ${col}, email, role) VALUES (?, ?, ?, ?, ?, 'player')`).bind(id, p.name, p.avatar, p.pid, p.email).run();
    user = (await db().prepare('SELECT * FROM users WHERE id = ?').bind(id).first<User>())!;
  } else {
    await db().prepare('UPDATE users SET avatar = COALESCE(?, avatar), email = COALESCE(email, ?) WHERE id = ?').bind(p.avatar, p.email, user.id).run();
  }
  const boot = bootstrapRole(user.discord_id ?? (p.provider === 'discord' ? p.pid : null), user.email ?? p.email);
  if (boot && user.role !== 'admin') { await db().prepare("UPDATE users SET role = 'admin' WHERE id = ?").bind(user.id).run(); user.role = 'admin'; }
  return user;
}

// ── Permissions ───────────────────────────────────────────────
export const canHost = (u: User | null) => u?.role === 'host' || u?.role === 'moderator' || u?.role === 'admin';
/** Moderators manage players and hosts (can make someone a host, never a moderator or admin). */
export const canManageUsers = (u: User | null) => u?.role === 'moderator' || u?.role === 'admin';
export const isAdmin = (u: User | null) => u?.role === 'admin';
/** Admins and moderators approve events; their own events need no approval (Grant, 12 DEC 2026). */
export const canApprove = (u: User | null) => u?.role === 'moderator' || u?.role === 'admin';
/** Sign-ups can open: the event was approved, or the person opening it approves events. */
export const isApproved = (ev: Ev, u: User | null) => ev.approval === 'approved' || canApprove(u);
/** Admins and moderators run every event; hosts run the events they created or were added to. */
export const runsEvent = (u: User | null, ev: Ev) => !!u && (u.role === 'admin' || u.role === 'moderator' || ev.created_by === u.id || ev.hosts.includes(u.id));

/** The draft room is for admins and co-hosts added to that league. Creators who are plain hosts, moderators and everyone else never see it (Grant, 09 DEC 2026). */
export const canUseDraftRoom = (u: User | null, ev: Ev) => !!u && ev.isLeague && (u.role === 'admin' || ev.hosts.includes(u.id));

// Migration 0011 (saved league templates) applies itself on first use, same idea as above.
let leagueExtras: Promise<void> | null = null;
export const ensureLeagueExtras = () => (leagueExtras ??= (async () => {
  try {
    await E.DB.prepare("CREATE TABLE IF NOT EXISTS league_templates (id TEXT PRIMARY KEY, name TEXT NOT NULL, config_json TEXT NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))").run();
    await E.DB.prepare("CREATE TABLE IF NOT EXISTS league_matches (event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE, week INTEGER NOT NULL, a TEXT NOT NULL, b TEXT NOT NULL, wa INTEGER NOT NULL, wb INTEGER NOT NULL, by_user TEXT, at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (event_id, week, a, b))").run();
    await E.DB.prepare("INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0011_league_extras.sql')").run().catch(() => {});
    await E.DB.prepare("INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0013_league_matches.sql')").run().catch(() => {});
  } catch { leagueExtras = null; }
})());
/** Reported week battles of a league (hosts enter them on the league home). */
export async function leagueResults(eventId: string) {
  await ensureLeagueExtras();
  return (await db().prepare('SELECT week, a, b, wa, wb FROM league_matches WHERE event_id = ?').bind(eventId).all<{ week: number; a: string; b: string; wa: number; wb: number }>()).results;
}
export type SavedTemplate = { id: string; name: string; config: LeagueConfig; pool: { tier: string; mons: string[] }[]; created_by: string; by: string };
/** Templates people saved from a league's settings (newest first), usable when creating any league. */
export async function savedTemplates(): Promise<SavedTemplate[]> {
  await ensureLeagueExtras();
  const rows = (await db().prepare('SELECT t.id, t.name, t.config_json, t.created_by, COALESCE(u.ign, u.name) AS by FROM league_templates t LEFT JOIN users u ON u.id = t.created_by ORDER BY t.created_at DESC LIMIT 100').all<{ id: string; name: string; config_json: string; created_by: string; by: string | null }>()).results;
  return rows.map((r) => { const raw = JSON.parse(r.config_json); return { id: r.id, name: r.name, config: normalizeLeague(raw), pool: Array.isArray(raw.pool) ? raw.pool : [], created_by: r.created_by, by: r.by ?? '' }; });
}

/** The league's draft (created empty the first time it is opened) and its version for saving. */
export async function getDraft(ev: Ev): Promise<{ state: DraftState; version: number }> {
  await ensureDraftTable();
  await db().prepare('INSERT OR IGNORE INTO league_drafts (event_id, state_json) VALUES (?, ?)').bind(ev.id, JSON.stringify(emptyDraft(ev.league!, s1Tiers as TierFile))).run();
  const r = (await db().prepare('SELECT state_json, version FROM league_drafts WHERE event_id = ?').bind(ev.id).first<{ state_json: string; version: number }>())!;
  return { state: normalizeDraft(JSON.parse(r.state_json), ev.league!, s1Tiers as TierFile), version: r.version };
}
/** Save only if nobody else saved since `version`. */
export async function saveDraft(ev: Ev, state: DraftState, version: number) {
  const r = await db().prepare("UPDATE league_drafts SET state_json = ?, version = version + 1, updated_at = datetime('now') WHERE event_id = ? AND version = ?").bind(JSON.stringify(state), ev.id, version).run();
  if (!r.meta.changes) throw new Error('Someone else changed the draft at the same moment. Reload and try again.');
}
export const freshBoard = (ev: Ev) => emptyDraft(ev.league!, s1Tiers as TierFile).board;

// ── Events and entries ────────────────────────────────────────
export async function getEvent(slug: string): Promise<Ev | null> {
  const row = await db().prepare('SELECT * FROM events WHERE slug = ?').bind(slug).first<EventRow>();
  if (!row) return null;
  const hosts = (await db().prepare('SELECT user_id FROM event_hosts WHERE event_id = ?').bind(row.id).all<{ user_id: string }>()).results.map((r) => r.user_id);
  const isLeague = row.kind === 'draft-league';
  return { ...row, rules: normalizeRules(JSON.parse(row.rules_json)), bracket: row.bracket_json ? JSON.parse(row.bracket_json) : null, hosts, isLeague, league: isLeague ? normalizeLeague(row.league_json ? JSON.parse(row.league_json) : {}) : null };
}

const toEntry = (r: any): Entry => ({ ...r, draw: r.draw_json ? JSON.parse(r.draw_json) : null, sets: r.team_json ? JSON.parse(r.team_json) : null, errors: r.team_errors ? JSON.parse(r.team_errors) : null });
export async function getEntries(eventId: string): Promise<Entry[]> {
  const r = await db().prepare('SELECT e.*, u.avatar, u.name FROM entries e JOIN users u ON u.id = e.user_id WHERE e.event_id = ? ORDER BY e.created_at').bind(eventId).all();
  return r.results.map(toEntry);
}
export async function getEntry(eventId: string, userId: string): Promise<Entry | null> {
  const r = await db().prepare('SELECT * FROM entries WHERE event_id = ? AND user_id = ?').bind(eventId, userId).first();
  return r ? toEntry(r) : null;
}

export async function getEntryById(eventId: string, entryId: string): Promise<Entry | null> {
  const r = await db().prepare('SELECT * FROM entries WHERE event_id = ? AND id = ?').bind(eventId, entryId).first();
  return r ? toEntry(r) : null;
}

/** Save the bracket only if nobody else changed it meanwhile. */
export async function saveBracket(ev: Ev, br: Bracket, extra: Partial<Pick<EventRow, 'status'>> = {}) {
  const res = await db().prepare('UPDATE events SET bracket_json = ?, bracket_version = bracket_version + 1, status = COALESCE(?, status) WHERE id = ? AND bracket_version = ?')
    .bind(JSON.stringify(br), extra.status ?? null, ev.id, ev.bracket_version).run();
  if (!res.meta.changes) throw new Error('Someone else changed the bracket at the same moment. Reload and try again.');
}

export const log = (eventId: string | null, userId: string | null, action: string, detail = '') =>
  db().prepare('INSERT INTO log (event_id, user_id, action, detail) VALUES (?, ?, ?, ?)').bind(eventId, userId, action, detail).run();

/** Registration is open now (status open and before the deadline). */
export const regOpen = (ev: Ev) => ev.status === 'open' && (!ev.reg_closes_at || Date.parse(ev.reg_closes_at) > Date.now());

/** What other people may see of a team: 'full' | 'names' | 'none'. Owners and hosts always see everything. */
export function sheetAccess(ev: Ev, viewer: User | null, ownerId: string): 'full' | 'names' | 'none' {
  if (viewer && (viewer.id === ownerId || runsEvent(viewer, ev))) return 'full';
  // Nobody else gets a sheet page (Grant, 14 DEC 2026: players could open each other's sheets during the event).
  // Opponents see each other's sheets only in the Battle room, when a challenge is accepted (rooms.ts).
  return 'none';
}

/** Kept letters/types by everyone except this user (for unique draws). */
export const takenByOthers = (entries: Entry[], userId: string) => entries.filter((e) => e.user_id !== userId).flatMap((e) => e.draw?.kept ?? []);

/** Remember a player's draw for this event (by account and by in-game name), so leaving and rejoining can't reroll it. */
export async function rememberDraw(eventId: string, userId: string, ign: string | null, drawJson: string) {
  const keys = [`u:${userId}`, ...(ign ? [`n:${ign.trim().toLowerCase()}`] : [])];
  for (const k of keys) await db().prepare("INSERT INTO draw_memory (event_id, key, draw_json) VALUES (?, ?, ?) ON CONFLICT(event_id, key) DO UPDATE SET draw_json = excluded.draw_json, at = datetime('now')").bind(eventId, k, drawJson).run();
}
/** A draw this account or in-game name already had in this event, if any. */
export async function recalledDraw(eventId: string, userId: string, ign: string | null) {
  const r = await db().prepare('SELECT draw_json FROM draw_memory WHERE event_id = ? AND key IN (?, ?) ORDER BY at DESC LIMIT 1').bind(eventId, `u:${userId}`, `n:${(ign ?? '').trim().toLowerCase()}`).first<{ draw_json: string }>();
  return r?.draw_json ?? null;
}
/** Host reset: forget the remembered draw too. */
export async function forgetDraw(eventId: string, userId: string, ign: string | null) {
  await db().prepare('DELETE FROM draw_memory WHERE event_id = ? AND key IN (?, ?)').bind(eventId, `u:${userId}`, `n:${(ign ?? '').trim().toLowerCase()}`).run();
}

/** Re-checks submitted teams against today's rules and saves any that changed, so a team approved before a rule existed
 *  doesn't stay approved (Grant, 28 DEC 2026: Statmons teams). Finished and running events keep what was approved. */
export async function recheckTeams(list: Entry[], rules: Rules, frozen = false): Promise<Entry[]> {
  if (!frozen) for (const e of list) if (e.submitted_at && e.team_text != null) {
    if (rules.draw.kind !== 'none' && e.draw?.stage !== 'done') continue; // draw reset or unfinished: nothing to check it against

    const c = checkTeam(e.team_text, rules, e.draw?.kept ?? []);
    if (JSON.stringify(c.errors) === JSON.stringify(e.errors ?? [])) continue;
    e.sets = c.sets; e.errors = c.errors;
    await db().prepare('UPDATE entries SET team_json = ?, team_errors = ? WHERE id = ? AND team_text = ?').bind(JSON.stringify(c.sets), JSON.stringify(c.errors), e.id, e.team_text).run(); // not if the player resubmitted meanwhile
  }
  return list;
}
