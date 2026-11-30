# Decisions
- **Separate site from ARdex** because ARdex is a non-sponsored tool built on Pokémon IP; events may want sponsors later. If events ever carry sponsors, review the sprite use on sheets (could switch to names + type labels only).
- **Server-side draws** so a refresh can't reroll and everyone can trust results; the wheel only animates to the saved result. Every draw is logged.
- **D1 + one bracket JSON per event** (with a version number for safe concurrent writes) because brackets are small and always read whole; reports and logs are rows.
- **Both players report** (like Challonge's "both confirm") because hosts can't watch every match; a host settles disagreements.
- **Bracket engine as pure functions with tests** (every size 2-33 played out with random upsets) because bracket bugs mid-tournament are the worst kind.
- **teamsheets.app folded in** as /sheets/ (exchange room: neither side sees the other's team until both are posted) per Grant, 30 NOV 2026.
- **Main site look, not ARdex** (Grant, 30 NOV 2026): events is part of the community site, so it shares aeronregion.net's styles; ARdex keeps its own data-tool look.
- **Challonge-style bracket** because the community already reads Challonge brackets (ARsmp); measured from their SVG (see aeron-server-notes/design-references.md).
- Manage page (Grant, 30 NOV 2026: "way too much, simpler, more general"): common settings visible, niche ones (seeding, Swiss rounds, letter pool, redraw combos, prefix names, clauses, banned moves/abilities) under "More options". Teams are approved automatically when they pass the rule check; no manual approval.
