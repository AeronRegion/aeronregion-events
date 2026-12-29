// Regulations and tiers hosts can start from (VGC regs A-J, Champions M-A to M-D, Smogon tiers incl. Little Cup).
// src/data/regs.json is written by ARdex's scripts/regs.mjs from Showdown's own rules; ARdex shows the same data at /formats/.
import data from '../data/regs.json' with { type: 'json' };
import { mons, toId, type Mon } from './dex.ts';
import { defaultRules, formatLabel, regNames, regGimmicks, REG_STAT_OVER, type Rules } from './rules.ts';

export type Reg = {
  id: string; group: string; section: string; order: number; checked: boolean; name: string; when: string | null; showdown: string; game: string;
  gameType: string; level: number; teamSize: number; picked: number | null; speciesClause: boolean; itemClause: boolean;
  restrictedMax: number; restricted: string[]; pool: string[]; megas: string[]; banned: string[]; items: string[]; megaBans: string[];
  banMoves: string[]; banAbilities: string[]; banItems: string[]; rules: string[];
};
// 1v1 (bring 3 pick 1) and 2v2 Doubles (bring 4 pick 2) don't fit the event team formats
// regs.json stores pool/items as keys into shared `lists`. Every Showdown format with a team builder is listed (Grant, 21 DEC 2026);
// formats ARdex couldn't check (custom games, Pet Mods with their own dex) are left out here.
const LISTS = (data as any).lists as Record<string, string[]>;
export const REGS = ((data as any).formats as any[])
  .filter((r) => r.checked !== false && !['sm-1v1', 'sm-2v2doubles'].includes(r.id) && !(r.teamSize < 3 || (r.picked && r.picked < 3)))
  .map((r) => ({ ...r, pool: LISTS[r.pool] ?? r.pool, items: LISTS[r.items] ?? r.items }) as Reg);
for (const r of REGS) regNames[r.id] = `${r.name} (${r.group})`;
// Gimmicks from the game and its clauses. Megas follow their base in every regulation (Grant, 06 DEC 2026), so Mega starts as Yes everywhere.
for (const r of REGS) regGimmicks[r.id] = {
  mega: true,
  tera: (r.game === 'sv' || r.game === 'natdex') && !r.id.startsWith('sd-gen8') && !r.rules.includes('Terastal Clause'),
  dynamax: r.id.startsWith('sd-gen8') && !/bdsp/.test(r.id) && !r.rules.includes('Dynamax Clause'),
};
export const regById = (id: string | undefined) => (id ? REGS.find((r) => r.id === id) ?? null : null);
export const REG_GROUPS = [...new Set(REGS.map((r) => r.group))];
/** What the short names stand for, shown next to them in pickers (Grant, 06 DEC 2026: "LC - Little Cup"). */
export const TIER_NAMES: Record<string, string> = {
  OU: 'OverUsed', UU: 'UnderUsed', RU: 'RarelyUsed', NU: 'NeverUsed', ZU: 'ZeroUsed', LC: 'Little Cup',
};
/** "LC (Little Cup)", "Doubles OU (OverUsed)"; names without an acronym stay as they are. No dates. */
export const regOption = (r: Reg) => {
  const ab = r.name.split(' ').pop()!;
  return TIER_NAMES[ab] ? `${r.name} (${TIER_NAMES[ab]})` : r.name;
};
/** Picker group names with VGC spelled out once. */
export const groupLabel = (g: string) => g.replace(/^VGC:/, 'VGC (Video Game Championships):');
export const regLabel = (r: Reg) => `${r.name}${r.group.startsWith('Smogon') ? '' : ` (${r.group.replace('VGC: ', '')})`}`;
export const GAME_NAME: Record<string, string> = { sv: 'Scarlet & Violet', champions: 'Pokémon Champions', natdex: 'National Dex', gen8: 'Sword & Shield', gen7: 'Sun & Moon / USUM', gen6: 'X & Y / ORAS', gen5: 'Black & White', gen4: 'Diamond, Pearl & Platinum', gen3: 'Ruby, Sapphire & Emerald', gen2: 'Gold & Silver', gen1: 'Red & Blue' };

/** Every Pokémon in any format of that game (cached: ~150 formats share a game, the Worker's CPU time is small). */
const gameCache = new Map<string, Set<string>>();
export const gamePool = (game: string) => { let s = gameCache.get(game); if (!s) { s = new Set(); for (const g of REGS) if (g.game === game) for (const n of g.pool) s.add(n); gameCache.set(game, s); } return s; };

// Fast lookups (the Worker checks 1,000+ Pokémon per page)
const cache = new Map<string, { pool: Set<string>; items: Set<string> }>();
const sets = (r: Reg) => {
  let c = cache.get(r.id);
  if (!c) { c = { pool: new Set([...r.pool, ...r.megas].map(toId)), items: new Set(r.items.map(toId)) }; cache.set(r.id, c); }
  return c;
};
/** The Pokémon exists in this regulation's game / Pokédex (bans are checked separately, so hosts can unban). */
export const inPool = (m: Mon, reg: Reg | null) => !reg || sets(reg).pool.has(toId(m.n));
/** The item is in this regulation's game. */
/** Items an event allows on top of its regulation's game (regs.json stays Showdown's exactly). Berry Juice isn't in Scarlet/Violet but the LC tournament allows it (Grant, 08 DEC 2026). */
export const EXTRA_ITEMS: Record<string, string[]> = { 'sm-lc': ['Berry Juice'], 'sm-doubleslc': ['Berry Juice'] };
export const itemInGame = (item: string, reg: Reg | null) => !reg || sets(reg).items.has(toId(item)) || (EXTRA_ITEMS[reg.id] ?? []).some((i) => toId(i) === toId(item));

/** Ban entries for a list of banned forms: the whole species when every form in the pool is banned, else "=Form". */
export function banEntries(r: Reg): string[] {
  const banned = new Set(r.banned.map(toId)), pool = new Set(r.pool.map(toId));
  const out: string[] = [], done = new Set<string>();
  for (const name of r.banned) {
    const m = mons.find((x) => toId(x.n) === toId(name)); if (!m) continue;
    if (done.has(m.b)) continue;
    const forms = mons.filter((x) => x.b === m.b && pool.has(toId(x.n)));
    if (forms.every((x) => banned.has(toId(x.n)))) { out.push(m.b); done.add(m.b); }
    else out.push(`=${m.n}`);
  }
  return out;
}

/** Applies a regulation to an event's rules: team settings, bans and restricted list. The draw and bracket stay as they were. */
export function applyReg(r0: Rules, reg: Reg): Rules {
  const r: Rules = structuredClone(r0);
  const d = defaultRules().team;
  r.team = {
    ...d, require: r0.team.require ?? d.require, reg: reg.id,
    size: reg.teamSize, level: reg.level, speciesClause: r0.team.speciesClause ?? true, itemClause: r0.team.itemClause ?? true,
    restrictedMax: reg.restrictedMax, restrictedGroups: [], restrictedExtra: reg.restricted.map((n) => `=${n}`), restrictedExclude: [], statOver: REG_STAT_OVER[reg.id] ?? null, gimmicks: { ...regGimmicks[reg.id] },
    bans: banEntries(reg), banMoves: [...reg.banMoves], banAbilities: [...reg.banAbilities], banItems: [...reg.banItems, ...reg.megaBans], banOHKO: false,
  };
  if (!r.team.gimmicks.tera) r.team.require = { ...r.team.require, tera: false };
  r.team.fullSets = r.team.require.item && r.team.require.ability && r.team.require.moves;
  r.style = /VGC/.test(reg.group) ? 'vgc' : reg.gameType === 'doubles' ? 'doubles' : 'singles';
  r.bring = reg.picked === 4 && reg.teamSize === 6 ? '6p4' : '6v6';
  r.sheets = reg.rules.includes('Open Team Sheets') ? 'open' : 'closed';
  r.format = formatLabel(r);
  return r;
}

export const ardexUrl = (reg: Reg) => `https://dex.aeronregion.net/formats/${reg.id}/`;
