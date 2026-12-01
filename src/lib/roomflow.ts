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
