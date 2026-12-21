// Picker entries (components/Picker.astro) for regulations, AR presets and Draft League templates.
// Pages call these; the picker only draws them.
import { REGS, regOption, GAME_NAME, ardexUrl, type Reg } from './regs';
import { PRESETS } from './rules';
import { findMon, formLabel } from './dex';
import { TEMPLATES, templateFacts, describeLeague, type LeagueConfig } from './league';
import type { PickItem, PickIcon } from '../components/Picker.astro';

/** One icon per species (Arceus' 18 forms show once), in Pokédex order. */
export function icons(names: string[]): PickIcon[] {
  const seen = new Set<string>(); const out: [number, PickIcon][] = [];
  for (const n of names) {
    const m = findMon(n.replace(/^=/, '')); if (!m) continue;
    const exact = n.startsWith('=');
    const k = exact ? m.n : m.b; if (seen.has(k)) continue; seen.add(k);
    out.push([m.num, [m.a, exact ? formLabel(m) : m.b]]);
  }
  return out.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}
const per = (n: number) => (n < 0 ? 'no limit' : `${n} per team`);
const clauses = (sp: boolean, it: boolean) => [sp && 'Species', it && 'Item'].filter(Boolean).join(', ') || 'None';
const groupName = (g: string) => g.replace(/^VGC: /, 'VGC ').replace('Smogon: Pokémon Champions', 'Champions tiers');

export function regItem(g: Reg, key = g.id): PickItem {
  // Showdown's long tail (sd-, Grant 21 DEC 2026: every Showdown format) shows counts and short ban lists only, so ~270
  // formats don't put hundreds of thousands of icons in the page; the full lists are on ARdex.
  const lite = g.id.startsWith('sd-');
  const ban = new Set(g.banned);
  const allowedN = lite ? g.pool.filter((n) => !ban.has(n)).length : 0;
  const allowed = lite ? [] : icons(g.pool.filter((n) => !ban.has(n)));
  const banned = lite && g.banned.length > 150 ? [] : icons(g.banned); const restricted = icons(g.restricted ?? []);
  const style = g.gameType === 'doubles' ? 'Doubles' : 'Singles';
  return {
    key, group: groupName(g.group), label: regOption(g), side: style,
    sub: [g.group, g.when].filter(Boolean).join(' · '),
    facts: [['Battle', style], ['Team', g.picked ? `Bring ${g.teamSize}, pick ${g.picked}` : `${g.teamSize} Pokémon`], ['Level', String(g.level)],
      ['Clauses', clauses(g.speciesClause, g.itemClause)], ['Restricted', restricted.length ? per(g.restrictedMax) : 'None'],
      ['Allowed', `${(lite ? allowedN : allowed.length).toLocaleString('en-US')} Pokémon from ${(GAME_NAME as any)[g.game] ?? g.game}`]],
    grids: [
      ...(restricted.length ? [{ title: 'Restricted', count: String(restricted.length), icons: restricted, open: true }] : []),
      ...(banned.length || !lite ? [{ title: 'Banned', count: String(banned.length), icons: banned, open: true }] : []),
      ...(lite ? [] : [{ title: 'Allowed', count: String(allowed.length), icons: allowed }]),
    ],
    link: ['Full rules on ARdex', ardexUrl(g)],
  };
}

const DRAW: Record<string, string> = {
  alphabet: 'Each player draws 2 letters and may only use Pokémon whose names start with them (Q and U never together; Iron Paradoxes use their second word).',
  monotype: 'Each player draws 2 types and keeps 1; everyone keeps a different type. Teams use only Pokémon of that type.',
  colors: 'Each player draws 1 Pokédex color (Bulbapedia\'s list, forms can differ) and may only use Pokémon of that color.',
  shinycolors: 'Each player draws 1 color and may only use Pokémon that are that color when shiny (estimated from HOME shiny artwork; the draw page shows which ones).',
  bothcolors: 'Each player draws 1 color and may use Pokémon whose Pokédex color OR shiny color matches it (bigger pool; the draw page shows which ones must be shiny).',
  multicolors: 'Multi Battles for up to 10 pairs. Players pair up first, then each pair draws one Pokédex color; every color goes to one pair only. Each player submits 4 Pokémon of the pair\'s color (8 per side).',
  vgc: 'No draw: any Pokémon not on the ban list.',
};
const NAMES: Record<string, string> = { alphabet: 'Alphabet Draw', monotype: 'Draft Monotype', vgc: 'Standard VGC', colors: 'Color Draw', shinycolors: 'Shiny Color Draw', bothcolors: 'Color Draw (normal or shiny)', multicolors: 'Multi Color Draw' };

export function presetItems(): PickItem[] {
  return (['vgc', 'alphabet', 'monotype', 'colors', 'shinycolors', 'bothcolors', 'multicolors'] as const).map((k) => {
    const r = PRESETS[k].rules(); const t = r.team;
    return {
      key: k, group: 'Aeron Region', label: NAMES[k], side: k === 'vgc' ? 'No draw' : 'Draw',
      sub: 'Aeron Region format', note: DRAW[k],
      facts: [['Battle', r.style === 'vgc' ? 'VGC doubles' : r.style[0].toUpperCase() + r.style.slice(1)], ['Team', r.bring === '6p4' ? 'Bring 6, pick 4' : r.bring === '4e' ? '4 each (8 per side)' : r.bring], ['Level', String(t.level)],
        ['Clauses', clauses(t.speciesClause, t.itemClause)], ['Restricted', t.restrictedMax > 0 ? `${t.restrictedMax} per team` : 'None'],
        ['Bracket', `${r.bracket.type === 'single' ? 'Single' : r.bracket.type === 'double' ? 'Double' : r.bracket.type} elim, BO${r.bracket.bestOf}`]],
      grids: [{ title: 'Banned', count: String(icons(t.bans).length), icons: icons(t.bans), open: true }],
      rows: [
        ...(t.banMoves.length || t.banOHKO ? [['Banned moves', [...t.banMoves, ...(t.banOHKO ? ['OHKO moves'] : [])].join(', ')] as [string, string]] : []),
        ...(t.banAbilities.length ? [['Banned abilities', t.banAbilities.join(', ')] as [string, string]] : []),
        ...(t.banItems.length ? [['Banned items', t.banItems.join(', ')] as [string, string]] : []),
      ],
    };
  });
}

const regCache = new Map<string, PickItem[]>(); // built once per Worker instance, not on every page view
export const regItems = (prefix = ''): PickItem[] => { let v = regCache.get(prefix); if (!v) { v = REGS.map((g) => regItem(g, prefix + g.id)); regCache.set(prefix, v); } return v; };

export function templateItems(saved: { id: string; name: string; config: LeagueConfig; by: string }[] = []): PickItem[] {
  const item = (key: string, group: string, label: string, side: string | undefined, sub: string, c: LeagueConfig): PickItem => {
    const f = templateFacts(c);
    return { key, group, label, side, sub, facts: [['Draft', f.draft], ['Team', f.team], ['Battles', f.battles], ['Season', f.season]], rows: describeLeague(c) };
  };
  return [
    ...saved.map((t) => item(`c:${t.id}`, 'Saved templates', t.name, t.by || undefined, 'Saved from a league', t.config)),
    ...TEMPLATES.map((t) => item(t.id, 'Templates', t.label, t.source || undefined, t.blurb, t.config())),
  ];
}
