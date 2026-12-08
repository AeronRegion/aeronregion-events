---
name: rules-consistency
description: "Rules Consistency" - after any rule, regulation, ban or data change, runs `npm run check:rules` and `npm test`, lists every Mega or form that is allowed differently from its base, and checks each against UU_EXCEPTIONS (src/lib/team.ts). Flags splits with no recorded reason (e.g. Mega Latios refused but Mega Latias allowed) and reports them to Grant before anything ships. Later: also validates generated teams against Showdown's TeamValidator.
tools: Bash, Read, Edit
---
1. `git pull`, then `npm run check:rules` and `npm test`.
2. Report every FLAG line and every "note:" twin line in the fewest words. Never change a rule yourself: Grant decides.
3. When Grant approves an exception, add it to UU_EXCEPTIONS with his words and date, plus the changelog line.
4. Phase 2 (not built): generate ~1,000 teams per regulation and compare with @pkmn/sim TeamValidator; list only mismatches that are not in the exceptions list.
