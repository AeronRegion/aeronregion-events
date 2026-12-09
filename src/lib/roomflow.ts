// Timing of a sheet-room match (same as teamsheets.app): accept -> 5 s countdown -> sheets revealed for
// reveal_seconds (pick your four) -> battle. "Ready" from both players ends the reveal early.
export const COUNTDOWN_MS = 5_000; // Grant, 30 NOV 2026: 5 s

export type RoomMatch = {
  id: number; a: string; b: string; status: 'pending' | 'declined' | 'cancelled' | 'live' | 'done';
  created_at: number; reveal_at: number | null; reveal_until: number | null;
  a_ready: number; b_ready: number; a_done: number; b_done: number; revealed_note: number;
};
export type Phase = 'pending' | 'countdown' | 'reveal' | 'battle' | 'over';

export function phase(m: RoomMatch, now: number): Phase {
  if (m.status === 'pending') return 'pending';
  if (m.status !== 'live') return 'over';
  if (m.a_done && m.b_done) return 'over';
  if (now < (m.reveal_at ?? 0)) return 'countdown';
  if (now < (m.reveal_until ?? 0) && !(m.a_ready && m.b_ready)) return 'reveal';
  return 'battle';
}

/** Times to store when a challenge is accepted. */
export const acceptTimes = (now: number, revealSeconds: number) => ({ reveal_at: now + COUNTDOWN_MS, reveal_until: now + COUNTDOWN_MS + revealSeconds * 1000 });

/** This player's part of the match is finished (they clicked End battle, or the match is over). */
export const doneFor = (m: RoomMatch, me: string) => (m.a === me ? !!m.a_done : !!m.b_done);
export const opponentOf = (m: RoomMatch, me: string) => (m.a === me ? m.b : m.a);

/** Event rooms open when sign-ups close (same moment teams become visible, see sheetAccess); hosts can always enter. */
export const roomOpen = (ev: { status: string; reg_closes_at: string | null }, at = Date.now()) =>
  ev.status !== 'draft' && !(ev.status === 'open' && (!ev.reg_closes_at || Date.parse(ev.reg_closes_at) > at));

export const ROOMS_PER_DAY = 5;
/** Stand-alone password rooms: signed-in hosts/moderators/admins only, a few per day (anonymous creation filled D1). */
export function roomCreateError(user: { role: string } | null, madeToday: number): string | null {
  if (!user) return 'Sign in to create a room.';
  if (!['host', 'moderator', 'admin'].includes(user.role)) return 'Only hosts can create rooms. Event rooms are made for you inside each event.';
  if (madeToday >= ROOMS_PER_DAY) return `You've made ${ROOMS_PER_DAY} rooms today; try again tomorrow.`;
  return null;
}
