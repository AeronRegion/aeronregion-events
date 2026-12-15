// Everything a team-sheet card shows, as plain data (server builds it; the room lobby draws it in the browser).
import { findMon, artUrl, boxIcon, itemIcon, moveType } from './dex';
import { dexPoke } from './fmt';
import type { PokeSet } from './team';

/** Showdown form names written out like the broadcast: "Mega Froslass", "Ogerpon (Wellspring Mask)". */
export const cardLabel = (name: string, base?: string) => {
  if (!base || name === base || !name.startsWith(base + '-')) return name;
  const form = name.slice(base.length + 1);
  const mega = form.match(/^Mega(?:-(\w+))?$/);
  if (mega) return `Mega ${base}${mega[1] ? ' ' + mega[1] : ''}`;
  return `${base} (${form.replace(/-/g, ' ')})`;
};

export type Card = { label: string; href: string; art: string; box: string; types: string[]; tera?: string; ability?: string; item?: string; itemIcon?: string; moves: { name: string; type: string | null }[] };

export const cardData = (sets: PokeSet[], namesOnly: boolean): Card[] => sets.map((s) => {
  const m = findMon(s.species);
  const c: Card = { label: cardLabel(s.species, m?.b), href: dexPoke(m?.b ?? s.species), art: s.shiny ? artUrl(m).replace('/home/', '/home/shiny/') : artUrl(m), box: boxIcon(m), types: m?.t ?? [], moves: [] };
  if (!namesOnly) {
    c.tera = s.tera; c.ability = s.ability; c.item = s.item; c.itemIcon = s.item ? itemIcon(s.item) : undefined;
    c.moves = s.moves.slice(0, 4).map((n) => ({ name: n, type: moveType(n) }));
  }
  return c;
});
