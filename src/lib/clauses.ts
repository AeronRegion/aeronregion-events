/** Standard clauses a host can toggle into the event's About (Manage > Event info; Grant, 06 DEC 2026). */
export const CLAUSES: { label: string; text: string }[] = [
  { label: 'Sleep Clause', text: 'Sleep Clause: you may not put more than one of your opponent\'s Pokémon to sleep at a time.' },
  { label: 'No-shows', text: 'If you aren\'t ready within 10 minutes of your match being called, you lose that match.' },
  { label: 'Disconnects', text: 'If a game is cut short by a crash or disconnect, it is replayed from the start with the same teams.' },
  { label: 'Timer', text: 'If time runs out, the player with more Pokémon left wins. If tied, the one with more total HP left wins.' },
  { label: 'No coaching', text: 'Spectators are welcome, but no giving advice to a player during their match.' },
  { label: 'Be respectful', text: 'Be respectful. No harassment, stalling or unsportsmanlike play.' },
  { label: 'Host decides', text: 'The host\'s decision is final on anything these rules don\'t cover.' },
];
