// Import tournaments from tourneymon.eu (Grant, 17 DEC 2026: "add this regulation somehow ... import active events from this site").
// Their public API: GET https://<host>/api/tournaments (list) and /api/tournaments/<slug> (one, under `tournament`).
// Grant, 17 DEC 2026: "it's not supposed to take the event, I just want the reg to build in ardex": running tourneymon
// tournaments are added to /api/dex/events as Teambuilder formats (their base format = our regulation, plus their bans).
import { defaultRules, formatLabel, type Rules } from './rules';
import { REGS, applyReg } from './regs';
import data from '../data/dex.json';
const MEGA_STONES = (data as any).megaStones as string[];

export const TM_DEFAULT = 'aeron.tourneymon.eu';

/** Only tourneymon.eu hosts are fetched (no other URLs from the form). Returns host + slug, or null. */
export function tmParse(input: string): { host: string; slug: string } | null {
  try {
    const u = new URL(input.trim().startsWith('http') ? input.trim() : `https://${input.trim()}`);
    if (u.protocol !== 'https:' || !/^([a-z0-9-]+\.)?tourneymon\.eu$/.test(u.hostname)) return null;
    const m = u.pathname.match(/^\/t\/([a-z0-9-]{1,80})\/?/);
    return m ? { host: u.hostname, slug: m[1] } : null;
  } catch { return null; }
}

const get = async (url: string) => {
  const r = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'AR Events (events.aeronregion.net)' }, cf: { cacheTtl: 600, cacheEverything: true } } as RequestInit);
  if (!r.ok) throw new Error(`tourneymon answered ${r.status}`);
  return r.json() as Promise<any>;
};

export type TmItem = { slug: string; name: string; status: string; startsAt: string | null; host: string; format: string; entries: number; url: string };
/** Tournaments on a tourneymon site that are still running (sign-ups open or bracket live). */
export async function tmActive(host = TM_DEFAULT): Promise<TmItem[]> {
  const d = await get(`https://${host}/api/tournaments`);
  return (d.tournaments ?? [])
    .filter((t: any) => !t.archived && !['finished', 'cancelled', 'draft'].includes(t.status))
    .map((t: any) => ({ slug: t.slug, name: String(t.name ?? t.slug).slice(0, 80), status: t.status, startsAt: t.startsAt ?? null, host: t.host?.displayName ?? t.hostName ?? '',
      format: t.format?.formatLabel ?? '', entries: t.entryCount ?? 0, url: `https://${host}/t/${t.slug}` }));
}

// Showdown format ids (their baseFormat) -> our regulation ids
const SHOWDOWN: Record<string, string> = Object.fromEntries(REGS.map((r) => [r.showdown.toLowerCase().replace(/[^a-z0-9]/g, ''), r.id]));
const regFor = (base: string) => {
  const k = String(base || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const guess = SHOWDOWN[k] ?? SHOWDOWN[k.replace(/^gen9/, 'gen9')] ??
    Object.entries(SHOWDOWN).find(([s]) => s.replace(/vgc\d{4}/, 'vgc') === k)?.[1];
  // "gen9nationaldex" is National Dex OU on Showdown
  return REGS.find((r) => r.id === (guess ?? (k === 'gen9nationaldex' ? 'nd-ou' : ''))) ?? null;
};

const TYPES = ['Normal', 'Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];
const ban = (b: any) => (typeof b === 'string' ? b : b?.includeForms === false ? `=${b.species}` : String(b?.species ?? '')).slice(0, 60);
const uniq = (a: string[]) => [...new Set(a.filter(Boolean))];

export type TmEvent = { reg: string | null; name: string; description: string; rewards: string; startsAt: string | null; rulesUrl: string; rules: Rules; regName: string | null; notes: string[] };

/** Fetch one tourneymon tournament and turn it into our event fields. */
export async function tmImport(host: string, slug: string): Promise<TmEvent> {
  const d = await get(`https://${host}/api/tournaments/${encodeURIComponent(slug)}`);
  const t = d.tournament ?? d;
  if (!t?.name) throw new Error('No tournament found at that link.');
  const f = t.format ?? {}, ru = t.rules ?? {}, notes: string[] = [], mech = ru.mechanics ?? {};
  const reg = regFor(ru.baseFormat);
  let r: Rules = reg ? applyReg(defaultRules(), reg) : defaultRules();
  if (!reg && ru.baseFormat) notes.push(`Their base format "${ru.baseFormat}" isn't one of our regulations: check the ban list.`);

  // Team + battle format
  const size = Math.min(6, Math.max(1, +f.teamSize || 6)), pick = +f.pickCount || size;
  r.team.size = size;
  r.team.level = Math.min(100, Math.max(1, +f.level || r.team.level));
  r.style = f.battleType === 'singles' ? 'singles' : f.battleType === 'triples' ? 'triples' : f.battleType === 'multi' ? 'multi' : 'doubles';
  r.bring = size === 6 && pick === 4 ? '6p4' : size === 3 ? '3v3' : '6v6';
  r.format = formatLabel(r);
  // Clauses
  const c = ru.clauses ?? {};
  if (typeof c.species === 'boolean') r.team.speciesClause = c.species;
  if (typeof c.item === 'boolean') r.team.itemClause = c.item;
  if (typeof c.ohko === 'boolean') r.team.banOHKO = c.ohko;
  // Bans on top of the regulation
  r.team.bans = uniq([...r.team.bans, ...(ru.bannedPokemon ?? []).map(ban)]);
  r.team.banItems = uniq([...r.team.banItems, ...(ru.bannedItems ?? []).map(String)]);
  r.team.banMoves = uniq([...r.team.banMoves, ...(ru.bannedMoves ?? []).map(String)]);
  r.team.banAbilities = uniq([...r.team.banAbilities, ...(ru.bannedAbilities ?? []).map(String)]);
  // Their own clauses ban these on top of Showdown's list (their rules page lists them)
  if (c.evasion) { r.team.banMoves.push('Double Team', 'Minimize'); r.team.banItems.push('Bright Powder', 'Lax Incense'); r.team.banAbilities.push('Sand Veil', 'Snow Cloak', 'Moody'); }
  if (c.batonPass) r.team.banMoves.push('Baton Pass');
  // Megas: tourneymon bans every Mega Stone in National Dex tiers below OU (Grant, 17 DEC 2026: "megas are banned", their rules
  // page lists all the stones), and everywhere when the tournament turns Megas off
  if (mech.mega === false || /^gen9nationaldex(uu|ru|nu|pu)$/.test(String(ru.baseFormat ?? ''))) r.team.banItems.push(...MEGA_STONES);
  // "Allowed anyway by the host": unbanned even though the format bans them
  const fa = ru.formatAllowed ?? {}, keep = (list: string[], allow: string[] | undefined) => {
    const a = new Set((allow ?? []).map((x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '')));
    return a.size ? list.filter((x) => !a.has(x.replace(/^=/, '').toLowerCase().replace(/[^a-z0-9]/g, ''))) : list;
  };
  r.team.bans = keep(r.team.bans, fa.species); r.team.banItems = uniq(keep(r.team.banItems, fa.items)); r.team.banMoves = uniq(keep(r.team.banMoves, fa.moves)); r.team.banAbilities = uniq(keep(r.team.banAbilities, fa.abilities));
  if (Array.isArray(ru.restricted) && ru.restricted.length) r.team.restrictedExtra = uniq([...r.team.restrictedExtra, ...ru.restricted.map(ban)]);
  // Bracket
  r.bracket.type = /double/.test(f.bracketType) ? 'double' : /swiss/.test(f.bracketType) ? 'swiss' : /round/.test(f.bracketType) ? 'roundrobin' : 'single';
  r.bracket.bestOf = [1, 3, 5].includes(+f.bestOf) ? +f.bestOf : r.bracket.bestOf;
  r.bracket.seeding = f.seeding === 'signup' ? 'signup' : 'random';
  r.bracket.thirdPlace = !!f.thirdPlaceMatch;
  r.bracket.grandFinalReset = !!f.grandFinalReset;
  r.sheets = t.fullSetsPublic ? 'open' : 'closed';
  if (+t.playerCap > 0) r.maxTeams = +t.playerCap;
  // Type draw
  const td = t.typeDraw;
  if (td?.enabled) {
    r.draw = { ...r.draw, kind: 'types', count: +td.draws || 2, keep: td.mode === 'draw' ? +td.draws || 2 : 1, unique: !!td.unique,
      pool: (td.pool?.length ? td.pool : TYPES).filter((x: string) => TYPES.includes(x)) };
  }

  // Everything we don't enforce goes into the About text, so players still read it
  const lines: string[] = [];
  if (t.description) lines.push(String(t.description));
  const mechs = [mech.mega === false && 'no Megas', mech.tera === false && 'no Tera', mech.zMoves && 'Z-Moves allowed', mech.dynamax && 'Dynamax allowed'].filter(Boolean);
  if (mechs.length) lines.push(`• ${mechs.join(', ')}`);
  for (const ml of ru.moveLimits ?? []) lines.push(`• ${ml.move}: at most ${ml.max} per team.`);
  for (const x of ru.customRules ?? []) lines.push(`• ${String(x)}`);
  for (const w of ru.warnings ?? []) if (!(ru.customRules ?? []).some((x: string) => x.includes(String(w.species ?? '~')))) lines.push(`• ${w.message}`);
  lines.push(`Imported from tourneymon: https://${host}/t/${slug}`);
  if ((ru.moveLimits ?? []).length || (ru.warnings ?? []).length || mech.mega === false || mech.tera === false) notes.push('Move limits, Tera/Mega rules and warnings are in the About text only: the team checker doesn\'t enforce them.');
  const rewards = [...(t.prizes ?? []).map((p: any) => `${p.place}: ${p.text}`), t.prizeNote ?? ''].filter(Boolean).join('\n');

  return { name: String(t.name).slice(0, 80), description: lines.join('\n').slice(0, 4000), rewards: rewards.slice(0, 1000), startsAt: t.startsAt ?? null,
    rulesUrl: `https://${host}/t/${slug}`, rules: r, regName: reg?.name ?? null, reg: reg?.id ?? null, notes };
}

/** Running tourneymon tournaments as Teambuilder formats (rules only; nothing is stored). Throws when their site can't be read, so callers keep the last good list. */
export async function tmFormats(host = TM_DEFAULT): Promise<{ slug: string; name: string; rules: Rules; reg: string | null; url: string }[]> {
  const list = (await tmActive(host)).slice(0, 10);
  const out = await Promise.all(list.map((t) => tmImport(host, t.slug).then((e) => ({ slug: `tm-${t.slug}`, name: `${e.name} (tourneymon)`, rules: e.rules, reg: e.reg, url: t.url })).catch(() => null)));
  const ok = out.filter((x): x is NonNullable<typeof x> => !!x);
  if (list.length && !ok.length) throw new Error('tourneymon: no tournament could be read');
  return ok;
}
