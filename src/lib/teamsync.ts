// Merging ARdex Teambuilder teams between devices (pure; used by /api/dex/teams).
// Each team has an id and u (when it last changed, ms). Deleted ids are kept in `gone` with their time.
// The newer copy of a team wins; a delete wins over copies older than it.
export type DexTeam = { id: string; u?: number; [k: string]: unknown };
export type Gone = { id: string; t: number };
export type TeamStore = { teams: DexTeam[]; gone: Gone[] };

export const LIMITS = { teams: 500, teamBytes: 40_000, gone: 1000 };
const GONE_DAYS = 180;

/** Cleans what a browser sent: drops anything that isn't a team, caps sizes. */
export function clean(input: unknown): TeamStore {
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const ok = (id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 40;
  const seen = new Set<string>();
  const teams: DexTeam[] = [];
  for (const t of Array.isArray(o.teams) ? o.teams : []) {
    if (!t || typeof t !== 'object' || !ok((t as DexTeam).id) || seen.has((t as DexTeam).id)) continue;
    if (JSON.stringify(t).length > LIMITS.teamBytes) continue;
    const u = Number((t as DexTeam).u);
    seen.add((t as DexTeam).id); teams.push({ ...(t as DexTeam), u: Number.isFinite(u) ? u : 0 });
    if (teams.length >= LIMITS.teams) break;
  }
  const gone: Gone[] = [];
  for (const g of Array.isArray(o.gone) ? o.gone : []) {
    if (g && ok(g.id) && Number.isFinite(Number(g.t))) gone.push({ id: g.id, t: Number(g.t) });
  }
  return { teams, gone };
}

/** Merges what a device sent into what's stored. Order: the device's order, then teams only the account has. */
export function merge(stored: TeamStore, incoming: TeamStore, now = Date.now()): TeamStore {
  const gone = new Map<string, number>();
  for (const g of [...stored.gone, ...incoming.gone]) gone.set(g.id, Math.max(gone.get(g.id) ?? 0, g.t));
  const pick = new Map<string, DexTeam>();
  const order: string[] = [];
  for (const t of [...incoming.teams, ...stored.teams]) {
    const have = pick.get(t.id);
    if (!have) { pick.set(t.id, t); order.push(t.id); }
    else if ((t.u ?? 0) > (have.u ?? 0)) pick.set(t.id, t);
  }
  const teams = order.map((id) => pick.get(id)!).filter((t) => !(gone.has(t.id) && gone.get(t.id)! >= (t.u ?? 0))).slice(0, LIMITS.teams);
  const live = new Set(teams.map((t) => t.id));
  const keep = [...gone].filter(([id, t]) => !live.has(id) && now - t < GONE_DAYS * 864e5)
    .sort((a, b) => b[1] - a[1]).slice(0, LIMITS.gone).map(([id, t]) => ({ id, t }));
  return { teams, gone: keep };
}

/** Where sign-in may send people back to: this site (relative paths), ARdex or the main site (aeronregion.net has the same Sign in menu since 05 DEC 2026). */
export const DEX_ORIGIN = 'https://dex.aeronregion.net';
export const MAIN_ORIGIN = 'https://aeronregion.net';
export function safeNext(next: string | null | undefined, devOrigins: string[] = []): string {
  const n = next ?? '/';
  // relative paths only; /\x, /<tab>/x and // all read as another host in browsers
  if (n.startsWith('/') && !/^\/[\/\\]/.test(n) && !/[\\\s]/.test(n)) return n;
  try {
    const u = new URL(n);
    if (u.origin === DEX_ORIGIN || u.origin === MAIN_ORIGIN || devOrigins.includes(u.origin)) return u.href;
  } catch {}
  return '/';
}
export const isDexNext = (n: string) => /^https?:\/\//.test(n);
