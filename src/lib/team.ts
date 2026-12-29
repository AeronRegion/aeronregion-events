// Showdown team text -> sets, and checks against an event's rules and the player's draw.
import { findMon, findItem, findMove, toId, letterOf, isMegaStone, stoneOf, megaFor, holderOf, type Mon } from './dex.ts';
import { OHKO_MOVES, UU_REGS, colorOf, colorFits, colorsFor, mustBeShiny, type Rules } from './rules.ts';
import { regById, inPool, itemInGame, banEntries, GAME_NAME } from './regs.ts';
import olderUU from '../data/older-uu.json' with { type: 'json' };

export type PokeSet = { species: string; nickname?: string; item?: string; noItem?: boolean; ability?: string; tera?: string; nature?: string; level?: number; evs?: string; ivs?: string; shiny?: boolean; moves: string[] };

/** Parses Showdown export text. Also accepts a plain list of names (one per line or comma separated). */
export function parseTeam(text: string): PokeSet[] {
  const blocks = text.replace(/\r/g, '').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  // A bare name list: one block whose lines have no Showdown markers
  // (a colon alone isn't a marker: "Type: Null" is a Pokémon; only Showdown's own keys count)
  if (blocks.length === 1 && !/@|^- |^(Ability|Tera Type|Level|EVs|IVs|Shiny|Happiness|Gigantamax|Dynamax Level|Hidden Power|Pok[eé] ?Ball):| Nature$/im.test(blocks[0])) {
    return blocks[0].split(/[\n,]/).map((s) => s.trim()).filter(Boolean).map((species) => ({ species: clean(species), moves: [] }));
  }
  return blocks.map((block) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const set: PokeSet = { species: '', moves: [] };
    let first = lines.shift()!;
    const at = first.indexOf(' @ ');
    if (at >= 0) { const it = first.slice(at + 3).trim(); if (/^(no item|none)$/i.test(it)) set.noItem = true; else set.item = it; first = first.slice(0, at); } // "@ No Item" = held nothing on purpose (counts as filled in)
    first = first.replace(/\s*\((M|F)\)\s*$/, '');
    const nick = first.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
    if (nick) { set.nickname = nick[1]; set.species = clean(nick[2]); } else set.species = clean(first);
    for (const l of lines) {
      if (l.startsWith('- ')) set.moves.push(l.slice(2).replace(/\s*\[.*\]$/, '').trim());
      else if (/^Ability:/i.test(l)) set.ability = l.slice(8).trim();
      else if (/^Tera Type:/i.test(l)) set.tera = l.slice(10).trim();
      else if (/^Level:/i.test(l)) set.level = Number(l.slice(6)) || undefined;
      else if (/^Shiny:\s*y/i.test(l)) set.shiny = true;
      else if (/^EVs:/i.test(l)) set.evs = l.slice(4).trim();
      else if (/^IVs:/i.test(l)) set.ivs = l.slice(4).trim();
      else if (/ Nature$/i.test(l)) set.nature = l.replace(/ Nature$/i, '').trim();
    }
    return set;
  });
}
const clean = (s: string) => s.replace(/-(Gmax)$/i, '').trim();

/** Back to Showdown text (canonical names). */
export function exportTeam(sets: PokeSet[], namesOnly = false): string {
  return sets.map((s) => {
    if (namesOnly) return s.species;
    const out = [s.species + (s.item ? ` @ ${s.item}` : s.noItem ? ' @ No Item' : '')];
    if (s.ability) out.push(`Ability: ${s.ability}`);
    if (s.level) out.push(`Level: ${s.level}`);
    if (s.shiny) out.push('Shiny: Yes');
    if (s.tera) out.push(`Tera Type: ${s.tera}`);
    if (s.evs) out.push(`EVs: ${s.evs}`);
    if (s.nature) out.push(`${s.nature} Nature`);
    if (s.ivs) out.push(`IVs: ${s.ivs}`);
    for (const m of s.moves) out.push(`- ${m}`);
    return out.join('\n');
  }).join(namesOnly ? '\n' : '\n\n');
}

/** Ban entry matches: "Kyogre" = every Kyogre form; "=Landorus" = only that exact form. */
// Cached: pages check 1,000+ Pokémon against the ban list, and the Worker has a small CPU budget (Error 1102 otherwise)
const banSets = new WeakMap<string[], { exact: Set<string>; any: Set<string> }>();
const monIds = new WeakMap<Mon, [string, string]>();
const idsOf = (m: Mon) => { let v = monIds.get(m); if (!v) { v = [toId(m.n), toId(m.b)]; monIds.set(m, v); } return v; };
export const isBanned = (m: Mon, bans: string[]) => {
  if (!bans.length) return false;
  let sets = banSets.get(bans);
  if (!sets) { sets = { exact: new Set(), any: new Set() }; for (const b of bans) (b.startsWith('=') ? sets.exact.add(toId(b.slice(1))) : sets.any.add(toId(b))); banSets.set(bans, sets); }
  const [n, base] = idsOf(m);
  return sets.exact.has(n) || sets.any.has(n) || sets.any.has(base);
};

/** UU-only rules (Grant, 07 DEC 2026: "I meant just for UU", "only use UU and lower"); every other event is unchanged. Floette-Eternal is Illegal in Showdown's DUU, so it stays out through the regulation's pool. */
export { UU_REGS };
export const inUU = (t: Rules['team']) => UU_REGS.has(t.reg ?? '');
/** Megas taken out of UU events, with their stones. Every other Mega follows its base like in every other event (Grant, 08 DEC 2026: "ban ONLY Mega Latios"; replaces the 07 DEC National Dex tier rule). Floette-Mega: Grant, 06 DEC 2026 ("remove mega eternal flower floette"). */
export const REMOVED_MEGAS = new Set(['Floette-Mega', 'Latios-Mega', 'Latias-Mega']); // Latias added (Grant, 10 DEC 2026: "ban mega latias")
/** Also refused in UU events: Palafin (Grant, 07 DEC 2026: "just remove base form since you can technically still have it hero"; its Hero form comes from switching in battle). */
export const UU_OUT = new Set(['Palafin', 'Palafin-Hero']);
/** Every deliberate UU exception with its reason, so odd-looking splits (Latios vs Latias) are visible and checkable: `npm run check:rules` flags any Mega whose status differs from its base without an entry here. */
export const UU_EXCEPTIONS: { name: string; reason: string }[] = [
  { name: 'Floette-Mega', reason: 'Grant, 06 DEC 2026: "remove mega eternal flower floette"' },
  { name: 'Latios-Mega', reason: 'Grant, 08 DEC 2026: "ban ONLY Mega Latios"' },
  { name: 'Latias-Mega', reason: 'Grant, 10 DEC 2026: "I said to ban mega latias"' },
  { name: 'Palafin', reason: 'Grant, 07 DEC 2026: remove base form (Hero form comes from switching in)' },
  { name: 'Palafin-Hero', reason: 'Follows Palafin' },
  { name: 'Floette-Eternal', reason: 'Illegal in Showdown DUU (outside the regulation pool), Grant 07 DEC 2026' },
];
export const REMOVED_STONES = new Set(['floettite', 'latiosite', 'latiasite']);

/** Pokémon that aren't in Scarlet & Violet but Smogon's National Dex rates UU or lower (293: RU, LC, NFE, UU, RUBL), allowed in UU events only (Grant, 07 DEC 2026: "I want it included in the event", not in the official regulation, so regs.json is untouched). Names come from Showdown's natDexTier; unrated battle/cosmetic forms and anything rated UUBL or higher stay out. */
const OLDER_UU = new Set((olderUU as string[]).map(toId));
/** Battle-only and cosmetic forms Smogon doesn't rate. In UU events they're allowed whenever their base Pokémon is (Grant, 07 DEC 2026: "if the base form is allowed for the forms, let the other also be allowed"). Not here on purpose: Floette-Eternal and Palafin-Hero (specifically refused while the base is allowed) and Eternatus-Eternamax (its base is banned). */
const BASE_FORMS = new Set(['Pikachu-Cosplay', 'Pikachu-Rock-Star', 'Pikachu-Belle', 'Pikachu-Pop-Star', 'Pikachu-PhD', 'Pikachu-Libre', 'Pichu-Spiky-eared', 'Darmanitan-Zen', 'Darmanitan-Galar-Zen', 'Meloetta-Pirouette', 'Greninja-Ash', 'Aegislash-Blade', 'Pumpkaboo-Small', 'Pumpkaboo-Large', 'Pumpkaboo-Super', 'Gourgeist-Small', 'Gourgeist-Large', 'Gourgeist-Super', 'Wishiwashi-School', 'Minior-Meteor', 'Eiscue-Noice']);
export const OLDER_UU_COUNT = OLDER_UU.size;
export const olderAllowed = (m: Mon, t: Rules['team']) => inUU(t) && OLDER_UU.has(toId(m.n));

/** Why a Pokémon can't be put on a team under these bans, or null (Grant, 25 DEC 2026: Mega Gengar listed as allowed while Shadow Tag,
 *  its only ability, is banned; "fix the method"). One rule for every Pokémon, used by usable() (ARdex's list) and checkTeam:
 *  every ability it can have is banned, its Mega Stone or every item the form needs is banned, or the move the form needs is banned. */
const idSets = new WeakMap<string[], { n: number; s: Set<string> }>(); // ban lists as id sets, built once per list (Worker CPU: usable() runs ~1500x per event)
const idSet = (list: string[] | undefined) => { if (!list) return null; let v = idSets.get(list); if (!v || v.n !== list.length) { v = { n: list.length, s: new Set(list.map(toId)) }; idSets.set(list, v); } return v.s; }; // rebuilt when the list grows or shrinks (hosts edit lists in place)
export const lockedOut = (m: Mon, t: Pick<Rules['team'], 'banAbilities' | 'banItems' | 'banMoves'> & { gimmicks?: Rules['team']['gimmicks'] }): string | null => {
  if (t.gimmicks?.mega === false && /-Mega/.test(m.n)) return 'Mega Evolution is off in this event';
  const has = (list: string[] | undefined, x: string) => !!idSet(list)?.has(toId(x));
  if (m.ab.length && m.ab.every((a) => has(t.banAbilities, a))) return m.ab.length === 1 ? `its only ability, ${m.ab[0]}, is banned` : `all of its abilities (${m.ab.join(', ')}) are banned`;
  const st = /-Mega/.test(m.n) ? stoneOf(m.n) : null;
  if (st && has(t.banItems, st)) return `${st} is banned`;
  if (m.ri?.length && m.ri.every((i) => has(t.banItems, i))) return `${m.ri.join(' / ')} ${m.ri.length > 1 ? 'are' : 'is'} banned`;
  if (m.rm && has(t.banMoves, m.rm)) return `${m.rm} is banned`;
  return null;
};
/** Shared-base-stat rule (Statmons; Grant, 28 DEC 2026). A Pokémon's lowest value for each stat: a Mega (or a holder of its stone) counts both before and after Mega Evolving, as on Showdown. */
export const STAT_NAMES = ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];
export const teamStats = (m: Mon, item?: string): number[] => {
  const base = /-Mega/.test(m.n) ? holderOf(m.n) ?? findMon(m.b) : null, mg = megaFor(m, item), mega = mg && (holderOf(mg.n) ?? m) === m ? mg : null;
  return m.s.map((v, i) => Math.min(v, base?.s[i] ?? v, mega?.s[i] ?? v));
};
export const statOk = (m: Mon, t: Pick<Rules['team'], 'statOver'>) => !t.statOver || teamStats(m).some((v) => v > t.statOver!);
/** Can be on a team under these rules: not banned, in the regulation's game/Pokédex, not a battle-only form. A Mega is usable whenever its base is (Grant, 06 DEC 2026), in every event. */
export const usable = (m: Mon, t: Rules['team']) => {
  const reg = regById(t.reg);
  if (isBanned(m, t.bans) || /-(Gmax|Totem|Primal)/.test(m.n) || lockedOut(m, t) || !statOk(m, t)) return false;
  // Megas follow their base Pokémon in every event, regulation or not (Grant, 06 DEC 2026: "update the mega to be allowed if the base form is"); form-named ones like Tatsugiri-Curly-Mega use the stored base. Ban the stone to ban a Mega.
  if (inUU(t) && (REMOVED_MEGAS.has(m.n) || UU_OUT.has(m.n))) return false;
  if (inUU(t) && BASE_FORMS.has(m.n)) { const base = findMon(m.b); return !!base && usable(base, t); }
  // ...unless its stone is banned (by the host or the regulation's megaBans): then the Mega isn't usable either, so ARdex and the team check agree (Grant, 23 DEC 2026: Mega Blastoise in AR Natdex RU)
  if (/-Mega/.test(m.n)) { const base = (t.statOver && holderOf(m.n)) || (findMon(m.n.split('-Mega')[0]) ?? (m.b ? findMon(m.b) : null)); return !!base && usable(base, { ...t, statOver: null }); } // statOk above already counted the base form's stats
  return inPool(m, reg) || olderAllowed(m, t) || isBanned(m, t.allow ?? []); // host's "Also allowed" list adds Pokémon outside the regulation
};

/** Event-made refusals ("Banned" on ARdex): the host's own bans (not the regulation's), the UU Mega/Palafin refusals, and Megas/forms of those. Anything else a regulation event refuses is outside the regulation ("Not in DUU"). `hostBans` = hostBans(t), computed once per event. */
const regBanCache = new Map<string, Set<string>>(); // banEntries scans every Pokémon: once per regulation (Worker CPU budget)
export const hostBans = (t: Rules['team']) => { const reg = regById(t.reg); if (!reg) return t.bans; let own = regBanCache.get(reg.id); if (!own) { own = new Set(banEntries(reg)); regBanCache.set(reg.id, own); } return t.bans.filter((b) => !own!.has(b)); };
export const bannedByEvent = (m: Mon, t: Rules['team'], hb: string[]): boolean => {
  if (isBanned(m, hb) || (inUU(t) && (REMOVED_MEGAS.has(m.n) || UU_OUT.has(m.n)))) return true;
  // locked out by a host ban (an ability, stone, item or move the regulation itself allows); the regulation's own bans read as "Not in <reg>"
  if (lockedOut(m, t)) { const reg = regById(t.reg); if (!reg || !lockedOut(m, { banAbilities: reg.banAbilities, banItems: [...reg.banItems, ...reg.megaBans], banMoves: reg.banMoves })) return true; }
  const base = /-Mega/.test(m.n) ? findMon(m.n.split('-Mega')[0]) ?? (m.b ? findMon(m.b) : null) : inUU(t) && BASE_FORMS.has(m.n) ? findMon(m.b) : null;
  return !!base && base !== m && bannedByEvent(base, t, hb);
};

/** Counts as restricted under this event's rules (its groups, plus the extra list). */
export const restrictedBy = (m: Mon, t: Rules['team']) => ((!!m.g && t.restrictedGroups.some((g) => m.g!.includes(g))) || isBanned(m, t.restrictedExtra)) && !isBanned(m, t.restrictedExclude ?? []);

/** One problem, tagged with the slot (index in the team text) and box it belongs to, so the builder can mark that box. */
export type Issue = { slot: number | null; field: 'species' | 'item' | 'ability' | 'tera' | 'move' | 'size' | null; value?: string; msg: string };

/**
 * Checks a team. `kept` is what the player drew and kept (letters or a type).
 * Returns the cleaned sets (canonical names), a list of problems (empty = legal) and the same problems tagged by box.
 */
export function checkTeam(text: string, rules: Rules, kept: string[]): { sets: PokeSet[]; errors: string[]; issues: Issue[] } {
  const raw = parseTeam(text);
  const issues: Issue[] = [];
  const add = (slot: number | null, field: Issue['field'], msg: string, value?: string) => issues.push({ slot, field, msg, ...(value ? { value } : {}) });
  const t = rules.team;
  const reg = regById(t.reg);
  const sets: PokeSet[] = [];
  const mons: Mon[] = [];
  const slotOf: number[] = []; // sets/mons index -> slot
  raw.forEach((s, i) => {
    const m = findMon(s.species);
    const label = s.species || `Slot ${i + 1}`;
    if (!m) { add(i, 'species', `${label}: not a Pokémon we know (check the spelling).`); return; }
    mons.push(m); slotOf.push(i);
    const set: PokeSet = { ...s, species: m.n };
    if (s.item) { const it = findItem(s.item); if (!it) add(i, 'item', `${m.n}: unknown item "${s.item}".`); else set.item = it; }
    set.moves = s.moves.map((mv) => { const f = findMove(mv); if (!f) add(i, 'move', `${m.n}: unknown move "${mv}".`, mv); return f ?? mv; });
    if (s.ability && !m.ab.some((a) => toId(a) === toId(s.ability!))) add(i, 'ability', `${m.n} can't have ${s.ability}.`);
    else if (s.ability) set.ability = m.ab.find((a) => toId(a) === toId(s.ability!));
    if (isBanned(m, t.bans)) add(i, 'species', `${m.n} is banned.`);
    else if (!statOk(m, t) && (!reg || inPool(m, reg) || olderAllowed(m, t) || isBanned(m, t.allow ?? []))) add(i, 'species', `${m.n} has no base stat over ${t.statOver}.`);
    else if (reg && (!inPool(m, reg) || inUU(t)) && !usable(m, t)) add(i, 'species', `${m.n} isn't allowed in ${reg.name}.`);
    else if (lockedOut(m, t)) add(i, 'species', `${m.n} can't be used: ${lockedOut(m, t)}.`); // same rule as ARdex's list // UU: also Palafin and refused Megas, which are in the pool (audit 08 DEC 2026)
    for (const mv of set.moves) if (t.banMoves.some((b) => toId(b) === toId(mv)) || (t.banOHKO && OHKO_MOVES.some((b) => toId(b) === toId(mv)))) add(i, 'move', `${m.n}: ${mv} is banned.`, mv);
    if (t.gimmicks?.mega === false && isMegaStone(set.item)) add(i, 'item', `${m.n}: ${set.item} isn't allowed (Mega Evolution is off in this event).`);
    else if (set.item && (t.banItems ?? []).some((b) => toId(b) === toId(set.item!))) add(i, 'item', `${m.n}: ${set.item} is banned.`);
    else if (set.item && inUU(t) && REMOVED_STONES.has(toId(set.item))) add(i, 'item', `${m.n}: ${set.item} isn't allowed (its Mega isn't allowed in UU events).`);
    else if (set.item && reg && !itemInGame(set.item, reg) && !isMegaStone(set.item)) add(i, 'item', `${m.n}: ${set.item} isn't in ${GAME_NAME[reg.game]} for ${reg.name}.`);
    // the Mega it turns into must be usable too (a host can ban "Blastoise-Mega" by name without banning the stone), so this matches ARdex's list (Grant, 23 DEC 2026)
    else if (set.item && isMegaStone(set.item)) { const mg = megaFor(m, set.item); if (mg && !usable(mg, t)) add(i, 'item', `${m.n}: ${set.item} isn't allowed (${mg.n} isn't allowed in this event).`); }
    if (set.ability && t.banAbilities.some((b) => toId(b) === toId(set.ability!))) add(i, 'ability', `${m.n}: ${set.ability} is banned.`);
    const req = t.require ?? { item: t.fullSets, ability: t.fullSets, moves: t.fullSets, tera: false };
    if (req.item && !set.item && !set.noItem) add(i, 'item', `${m.n}: add its item.`);
    if (req.ability && !set.ability) add(i, 'ability', `${m.n}: add its ability.`);
    if (req.moves && !set.moves.length) add(i, 'move', `${m.n}: add its moves.`);
    if (t.gimmicks?.tera === false || isMegaStone(set.item)) delete set.tera; // Tera is off (pasted sets still carry a Tera line, so it's dropped, not refused), or a Mega Stone holder can't Terastallize
    else if (req.tera && !set.tera) add(i, 'tera', `${m.n}: add its Tera type.`);
    if (set.moves.length > 4) add(i, 'move', `${m.n} has more than 4 moves.`);
    // Draw restriction
    if (rules.draw.kind === 'letters' && kept.length && !kept.includes(letterOf(m, rules.draw.ironSurname, rules.draw.letterOverrides))) add(i, 'species', `${m.n} doesn't start with ${kept.join(' or ')}.`);
    if (rules.draw.kind === 'types' && kept.length && !kept.some((ty) => m.t.includes(ty))) add(i, 'species', `${m.n} isn't ${kept.join(' or ')} type.`);
    if (rules.draw.kind === 'colors' && kept.length && !colorFits(m, rules.draw, kept)) add(i, 'species', rules.draw.shiny === 'both' ? `${m.n} is ${colorsFor(m, rules.draw).c} (${colorsFor(m, rules.draw).cs} when shiny), not ${kept.join(' or ')}.` : rules.draw.shiny ? `${m.n} is ${colorOf(m, rules.draw)} when shiny, not ${kept.join(' or ')}.` : `${m.n} is ${colorOf(m, rules.draw)}${rules.draw.colorOverrides?.[m.n] ? ' in this event' : ' in the Pokédex'}, not ${kept.join(' or ')}.`);
    // Shiny color draws (Grant, 15 DEC 2026): a Pokémon that fits only through its shiny color has to be shiny
    if (rules.draw.kind === 'colors' && kept.length && colorFits(m, rules.draw, kept) && mustBeShiny(m, rules.draw, kept) && !set.shiny)
      add(i, 'species', `${m.n} counts as ${kept.join(' or ')} only when shiny: mark it shiny ("Shiny: Yes").`);
    sets.push(set);
  });
  if (raw.length !== t.size) add(null, 'size', `The team needs exactly ${t.size} Pokémon (has ${raw.length}).`);
  if (t.speciesClause) {
    const seen = new Map<number, number>();
    mons.forEach((m, k) => {
      const first = seen.get(m.num);
      if (first === undefined) { seen.set(m.num, k); return; }
      const msg = `Species Clause: ${mons[first].n} and ${m.n} share a Pokédex number.`;
      add(slotOf[first], 'species', msg); add(slotOf[k], 'species', msg);
    });
  }
  if (t.itemClause) {
    const seen = new Map<string, number>();
    sets.forEach((s, k) => {
      if (!s.item) return;
      const first = seen.get(s.item);
      if (first === undefined) { seen.set(s.item, k); return; }
      const msg = `Item Clause: ${s.item} is held twice.`;
      add(slotOf[first], 'item', msg); add(slotOf[k], 'item', msg);
    });
  }
  if (t.statOver) {
    // Pokémon with no stat over the line already have their own message; the rest must share one
    const st = sets.map((s, k) => ({ k, v: teamStats(mons[k], s.item) })).filter((x) => x.v.some((v) => v > t.statOver!));
    const fit = STAT_NAMES.map((_, i) => st.filter((x) => x.v[i] > t.statOver!).length);
    const best = fit.indexOf(Math.max(...fit));
    if (st.length && fit[best] < st.length) {
      const out = st.filter((x) => x.v[best] <= t.statOver!);
      const msg = `All Pokémon must share one base stat over ${t.statOver}. Closest is ${STAT_NAMES[best]}, but ${out.map((x) => `${mons[x.k].n} has ${x.v[best]}`).join(', ')}.`;
      for (const x of out) add(slotOf[x.k], 'species', msg);
    }
  }
  if (t.restrictedMax >= 0) {
    const rt = { ...t, restrictedGroups: t.restrictedGroups ?? ['L', 'M', 'P', 'U'], restrictedExtra: t.restrictedExtra ?? [] };
    const r = mons.map((m, k) => [m, k] as const).filter(([m]) => restrictedBy(m, rt));
    if (r.length > t.restrictedMax) {
      const msg = `Only ${t.restrictedMax} restricted Pokémon allowed; this team has ${r.length}: ${r.map(([m]) => m.n).join(', ')}.`;
      for (const [, k] of r) add(slotOf[k], 'species', msg);
    }
  }
  const seenIssue = new Set<string>();
  const uniq = issues.filter((x) => { const key = `${x.slot}|${x.field}|${x.value ?? ''}|${x.msg}`; if (seenIssue.has(key)) return false; seenIssue.add(key); return true; });
  return { sets, errors: [...new Set(uniq.map((x) => x.msg))], issues: uniq };
}

/** General problem labels for hosts: say what kind of problem a team has without naming its Pokémon, moves or items. */
export function generalProblems(errors: string[], t?: { banMoves?: string[]; banItems?: string[]; banAbilities?: string[] }): string[] {
  const n = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
  const has = (list: string[] | undefined, x: string) => (list ?? []).some((b) => n(b) === n(x));
  const label = (m: string): string => {
    if (/^The team needs exactly/.test(m)) return 'Wrong number of Pokémon';
    if (/not a Pokémon we know/.test(m)) return 'Unrecognized Pokémon name';
    if (/unknown item/.test(m)) return 'Unrecognized item';
    if (/unknown move/.test(m)) return 'Unrecognized move';
    if (/^Species Clause/.test(m)) return 'Species Clause (two of the same Pokémon)';
    if (/^Item Clause/.test(m)) return 'Item Clause (same item twice)';
    if (/^Only \d+ restricted/.test(m)) return 'Too many restricted Pokémon';
    if (/add its item/.test(m)) return 'Missing item';
    if (/add its ability/.test(m)) return 'Missing ability';
    if (/add its moves/.test(m)) return 'Missing moves';
    if (/add its Tera type/.test(m)) return 'Missing Tera type';
    if (/more than 4 moves/.test(m)) return 'More than 4 moves';
    if (/base stat over/.test(m)) return 'Base stat rule (not all share a stat)';
    if (/can't have /.test(m)) return "Ability the Pokémon can't have";
    if (/doesn't start with|type\.$|in the Pokédex, not/.test(m)) return "Pokémon outside the player's draw";
    if (/isn't allowed in /.test(m)) return 'Pokémon not allowed in the regulation';
    if (/isn't in .* for |its Mega isn't allowed|Mega Evolution is off/.test(m)) return 'Item not allowed in the regulation';
    const b = m.match(/^[^:]+: (.+) is banned\.$/);
    if (b) return has(t?.banMoves, b[1]) || /OHKO/i.test(m) ? 'Banned move' : has(t?.banItems, b[1]) ? 'Banned item' : has(t?.banAbilities, b[1]) ? 'Banned ability' : 'Banned move, item or ability';
    if (/is banned\.$/.test(m)) return 'Banned Pokémon';
    return 'Other rule problem';
  };
  const count = new Map<string, number>();
  for (const e of errors) { const l = label(e); count.set(l, (count.get(l) ?? 0) + 1); }
  return [...count].map(([l, c]) => (c > 1 ? `${l} (×${c})` : l));
}
