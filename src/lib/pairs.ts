// Multi Battles (Grant, 14 DEC 2026): players sign up alone, then pair up. One invites, the other accepts.
// A pair plays the bracket as one competitor; its id in the bracket is the inviter's entry id (pair.a),
// so score reports, Swiss and the rest keep working on plain ids. Pure functions; pages and server.ts do the SQL.

export type Pair = { id: string; a: string; b: string; status: 'pending' | 'accepted' }; // a invited b (entry ids)
export type Member = { id: string; ign: string; draw?: string[] };
export type Competitor = { id: string; members: string[]; name: string };

/** Pairs are only formed and changed before the bracket starts. */
export const PAIR_SIZE = 2;

/** The accepted pair this entry is in, if any. */
export const pairOf = (pairs: Pair[], entry: string) => pairs.find((p) => p.status === 'accepted' && (p.a === entry || p.b === entry)) ?? null;
/** The other player of an accepted pair. */
export const partnerOf = (pairs: Pair[], entry: string) => { const p = pairOf(pairs, entry); return p ? (p.a === entry ? p.b : p.a) : null; };
/** Invites waiting for this entry to answer. */
export const invitesFor = (pairs: Pair[], entry: string) => pairs.filter((p) => p.status === 'pending' && p.b === entry);
/** Invites this entry sent that are still waiting. */
export const invitesFrom = (pairs: Pair[], entry: string) => pairs.filter((p) => p.status === 'pending' && p.a === entry);

/** Why `from` can't invite `to` right now, or null when the invite is fine. */
export function inviteProblem(pairs: Pair[], from: string, to: string, entries: string[]): string | null {
  if (!entries.includes(from)) return 'Sign up for this event first.';
  if (!entries.includes(to)) return 'That player has not signed up for this event.';
  if (from === to) return "You can't team up with yourself.";
  if (pairOf(pairs, from)) return 'You already have a partner. Leave your pair first.';
  if (pairOf(pairs, to)) return 'That player already has a partner.';
  if (pairs.some((p) => p.status === 'pending' && p.a === from && p.b === to)) return 'You already invited that player.';
  return null;
}

/** What an invite to `to` should do: 'accept' when `to` already invited `from` (both asked each other), else 'invite'. */
export const inviteKind = (pairs: Pair[], from: string, to: string): { kind: 'invite' } | { kind: 'accept'; pair: Pair } => {
  const back = pairs.find((p) => p.status === 'pending' && p.a === to && p.b === from);
  return back ? { kind: 'accept', pair: back } : { kind: 'invite' };
};

/** Why `me` can't accept this invite, or null. */
export function acceptProblem(pairs: Pair[], pairId: string, me: string): string | null {
  const p = pairs.find((x) => x.id === pairId);
  if (!p || p.status !== 'pending') return 'That invite is gone.';
  if (p.b !== me) return 'That invite is not for you.';
  if (pairOf(pairs, p.a)) return 'That player already found a partner.';
  if (pairOf(pairs, me)) return 'You already have a partner. Leave your pair first.';
  return null;
}

/** Invites to delete once a pair is accepted: every other pending invite either player sent or got. */
export const staleAfterAccept = (pairs: Pair[], accepted: Pair) =>
  pairs.filter((p) => p.id !== accepted.id && p.status === 'pending' && [p.a, p.b].some((x) => x === accepted.a || x === accepted.b)).map((p) => p.id);

/** Pairs this entry may remove: its own pending invites (cancel), invites to it (decline) or its accepted pair (leave). */
export const canDrop = (pairs: Pair[], pairId: string, me: string) => { const p = pairs.find((x) => x.id === pairId); return !!p && (p.a === me || p.b === me); };

/** Host override: why these two can't be paired, or null. */
export function hostPairProblem(pairs: Pair[], x: string, y: string, entries: string[]): string | null {
  if (!x || !y || x === y) return 'Pick two different players.';
  if (!entries.includes(x) || !entries.includes(y)) return 'Both players must be signed up.';
  if (pairOf(pairs, x) || pairOf(pairs, y)) return 'One of them already has a partner. Unpair them first.';
  return null;
}

/** "PlayerA & PlayerB" (in-game names, inviter first). */
export const pairName = (p: Pair, ign: Record<string, string>) => `${ign[p.a] ?? '?'} & ${ign[p.b] ?? '?'}`;

/** Accepted pairs as bracket competitors, in the order the pairs were made. */
export function competitors(pairs: Pair[], members: Member[]): Competitor[] {
  const ign = Object.fromEntries(members.map((m) => [m.id, m.ign]));
  return pairs.filter((p) => p.status === 'accepted' && p.a in ign && p.b in ign).map((p) => ({ id: p.a, members: [p.a, p.b], name: pairName(p, ign) }));
}

/** Signed-up players with no accepted partner ("Looking for a partner"). */
export const unpaired = <T extends { id: string }>(pairs: Pair[], entries: T[]) => entries.filter((e) => !pairOf(pairs, e.id));

/** The bracket id an entry plays under: its pair's id in multi events, else its own id. */
export const competitorOf = (pairs: Pair[], entry: string, multi: boolean) => (multi ? pairOf(pairs, entry)?.a ?? null : entry);

/** Names, draws and members keyed by bracket id, for bracket pages. Draws join both players' kept letters/types. */
export function bracketLabels(pairs: Pair[], members: Member[]) {
  const by = Object.fromEntries(members.map((m) => [m.id, m]));
  const names: Record<string, string> = {}, draws: Record<string, string[]> = {}, team: Record<string, string[]> = {};
  for (const c of competitors(pairs, members)) {
    names[c.id] = c.name;
    draws[c.id] = [...new Set(c.members.flatMap((id) => by[id]?.draw ?? []))];
    team[c.id] = c.members;
  }
  return { names, draws, team };
}
