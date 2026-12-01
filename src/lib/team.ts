// Showdown team text -> sets, and checks against an event's rules and the player's draw.
import { findMon, findItem, findMove, toId, letterOf, isMegaStone, type Mon } from './dex.ts';
import { OHKO_MOVES, type Rules } from './rules.ts';

export type PokeSet = { species: string; nickname?: string; item?: string; ability?: string; tera?: string; nature?: string; level?: number; evs?: string; ivs?: string; moves: string[] };

/** Parses Showdown export text. Also accepts a plain list of names (one per line or comma separated). */
export function parseTeam(text: string): PokeSet[] {
  const blocks = text.replace(/\r/g, '').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  // A bare name list: one block whose lines have no Showdown markers
  if (blocks.length === 1 && !/[@:]|^- /m.test(blocks[0])) {
    return blocks[0].split(/[\n,]/).map((s) => s.trim()).filter(Boolean).map((species) => ({ species: clean(species), moves: [] }));
  }
  return blocks.map((block) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const set: PokeSet = { species: '', moves: [] };
    let first = lines.shift()!;
    const at = first.indexOf(' @ ');
    if (at >= 0) { set.item = first.slice(at + 3).trim(); first = first.slice(0, at); }
    first = first.replace(/\s*\((M|F)\)\s*$/, '');
    const nick = first.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
    if (nick) { set.nickname = nick[1]; set.species = clean(nick[2]); } else set.species = clean(first);
    for (const l of lines) {
      if (l.startsWith('- ')) set.moves.push(l.slice(2).replace(/\s*\[.*\]$/, '').trim());
      else if (/^Ability:/i.test(l)) set.ability = l.slice(8).trim();
      else if (/^Tera Type:/i.test(l)) set.tera = l.slice(10).trim();
      else if (/^Level:/i.test(l)) set.level = Number(l.slice(6)) || undefined;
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
    const out = [s.species + (s.item ? ` @ ${s.item}` : '')];
    if (s.ability) out.push(`Ability: ${s.ability}`);
    if (s.level) out.push(`Level: ${s.level}`);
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

/** Counts as restricted under this event's rules (its groups, plus the extra list). */
export const restrictedBy = (m: Mon, t: Rules['team']) => ((!!m.g && t.restrictedGroups.some((g) => m.g!.includes(g))) || isBanned(m, t.restrictedExtra)) && !isBanned(m, t.restrictedExclude ?? []);

/**
 * Checks a team. `kept` is what the player drew and kept (letters or a type).
 * Returns the cleaned sets (canonical names) and a list of problems; an empty list means it's legal.
 */
export function checkTeam(text: string, rules: Rules, kept: string[]): { sets: PokeSet[]; errors: string[] } {
  const raw = parseTeam(text);
  const errors: string[] = [];
  const t = rules.team;
  const sets: PokeSet[] = [];
  const mons: Mon[] = [];
  raw.forEach((s, i) => {
    const m = findMon(s.species);
    const label = s.species || `Slot ${i + 1}`;
    if (!m) { errors.push(`${label}: not a Pokémon we know (check the spelling).`); return; }
    mons.push(m);
    const set: PokeSet = { ...s, species: m.n };
    if (s.item) { const it = findItem(s.item); if (!it) errors.push(`${m.n}: unknown item "${s.item}".`); else set.item = it; }
    set.moves = s.moves.map((mv) => { const f = findMove(mv); if (!f) errors.push(`${m.n}: unknown move "${mv}".`); return f ?? mv; });
    if (s.ability && !m.ab.some((a) => toId(a) === toId(s.ability!))) errors.push(`${m.n} can't have ${s.ability}.`);
    else if (s.ability) set.ability = m.ab.find((a) => toId(a) === toId(s.ability!));
    if (isBanned(m, t.bans)) errors.push(`${m.n} is banned.`);
    for (const mv of set.moves) if (t.banMoves.some((b) => toId(b) === toId(mv)) || (t.banOHKO && OHKO_MOVES.some((b) => toId(b) === toId(mv)))) errors.push(`${m.n}: ${mv} is banned.`);
    if (set.item && (t.banItems ?? []).some((b) => toId(b) === toId(set.item!))) errors.push(`${m.n}: ${set.item} is banned.`);
    if (set.ability && t.banAbilities.some((b) => toId(b) === toId(set.ability!))) errors.push(`${m.n}: ${set.ability} is banned.`);
    const req = t.require ?? { item: t.fullSets, ability: t.fullSets, moves: t.fullSets, tera: false };
    if (req.item && !set.item) errors.push(`${m.n}: add its item.`);
    if (req.ability && !set.ability) errors.push(`${m.n}: add its ability.`);
    if (req.moves && !set.moves.length) errors.push(`${m.n}: add its moves.`);
    if (isMegaStone(set.item)) delete set.tera; // a Mega Stone holder can't Terastallize
    else if (req.tera && !set.tera) errors.push(`${m.n}: add its Tera type.`);
    if (set.moves.length > 4) errors.push(`${m.n} has more than 4 moves.`);
    // Draw restriction
    if (rules.draw.kind === 'letters' && kept.length && !kept.includes(letterOf(m, rules.draw.ironSurname, rules.draw.letterOverrides))) errors.push(`${m.n} doesn't start with ${kept.join(' or ')}.`);
    if (rules.draw.kind === 'types' && kept.length && !kept.some((ty) => m.t.includes(ty))) errors.push(`${m.n} isn't ${kept.join(' or ')} type.`);
    if (rules.draw.kind === 'colors' && kept.length && !kept.includes(m.c)) errors.push(`${m.n} is ${m.c} in the Pokédex, not ${kept.join(' or ')}.`);
    sets.push(set);
  });
  if (raw.length !== t.size) errors.push(`The team needs exactly ${t.size} Pokémon (has ${raw.length}).`);
  if (t.speciesClause) {
    const seen = new Map<number, string>();
    for (const m of mons) { if (seen.has(m.num)) errors.push(`Species Clause: ${seen.get(m.num)} and ${m.n} share a Pokédex number.`); else seen.set(m.num, m.n); }
  }
  if (t.itemClause) {
    const seen = new Set<string>();
    for (const s of sets) if (s.item) { if (seen.has(s.item)) errors.push(`Item Clause: ${s.item} is held twice.`); seen.add(s.item); }
  }
  if (t.restrictedMax >= 0) {
    const r = mons.filter((m) => restrictedBy(m, { ...t, restrictedGroups: t.restrictedGroups ?? ['L', 'M', 'P', 'U'], restrictedExtra: t.restrictedExtra ?? [] }));
    if (r.length > t.restrictedMax) errors.push(`Only ${t.restrictedMax} restricted Pokémon allowed; this team has ${r.length}: ${r.map((m) => m.n).join(', ')}.`);
  }
  return { sets, errors: [...new Set(errors)] };
}
