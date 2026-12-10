/** Standard clauses a host can toggle into the event's About (Manage > Event info; Grant, 06 DEC 2026). */
// `check` = the Teams/Ban list checkbox the clause also switches (Grant, 09 DEC 2026: every clause is a button, and Item Clause turns on "No duplicate items").
export const CLAUSES: { label: string; text: string; check?: string }[] = [
  { label: 'Species Clause', text: 'Species Clause: no two Pokémon with the same Pokédex number.', check: 'tspecies' },
  { label: 'Item Clause', text: 'Item Clause: no two Pokémon may hold the same item.', check: 'titem' },
  { label: 'OHKO Clause', text: 'OHKO Clause: Fissure, Guillotine, Horn Drill and Sheer Cold are banned.', check: 'tohko' },
  { label: 'Evasion Clause', text: 'Evasion Clause: Double Team and Minimize are banned.' },
  { label: 'Moody Clause', text: 'Moody Clause: the Moody ability is banned.' },
  { label: 'Sleep Clause', text: 'Sleep Clause: you may not put more than one of your opponent\'s Pokémon to sleep at a time.' },
  { label: 'No-shows', text: 'If you aren\'t ready within 10 minutes of your match being called, you lose that match.' },
  { label: 'Disconnects', text: 'If a game is cut short by a crash or disconnect, it is replayed from the start with the same teams.' },
  { label: 'Timer', text: 'If time runs out, the player with more Pokémon left wins. If tied, the one with more total HP left wins.' },
  { label: 'No coaching', text: 'Spectators are welcome, but no giving advice to a player during their match.' },
  { label: 'Be respectful', text: 'Be respectful. No harassment, stalling or unsportsmanlike play.' },
  { label: 'Host decides', text: 'The host\'s decision is final on anything these rules don\'t cover.' },
];
