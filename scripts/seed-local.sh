#!/usr/bin/env bash
# Local test data: an admin, an Alphabet Draw event mid-registration and a finished Draft Monotype Swiss event.
# Needs `npm run build` + wrangler dev on :8787 with DEV_LOGIN=1 in .dev.vars. Cookies go to .cache/seed/.
set -e
H=${H:-http://localhost:8787}; O="-H Origin:$H"; C=.cache/seed; mkdir -p $C
login(){ curl -s -c $C/$1.txt -o /dev/null "$H/auth/dev?name=$1&role=${2:-}"; }
post(){ curl -s -b $C/$1.txt $O -o /dev/null -X POST "$H$2" "${@:3}"; }
draw(){ curl -s -b $C/$1.txt $O -H 'Content-Type: application/json' -X POST $H/api/draw -d "$2"; }
login Grant admin
post Grant /new --data-urlencode "name=Alphabet Draw Tournament" -d "slug=alphabet-draw&preset=alphabet&tz=360&starts=2026-12-05T13:00&closes=2026-12-04T23:59"
post Grant /e/alphabet-draw/manage -d "action=status&to=open"
post Grant /e/alphabet-draw/manage --data-urlencode "action=details" --data-urlencode "name=Alphabet Draw Tournament" -d "tz=360&starts=2026-12-05T13:00&closes=2026-12-04T23:59" \
  --data-urlencode "rules_url=https://example.com/AR_ALPHABET_DRAW_V1.0.pdf" \
  --data-urlencode "description=Draw 2 letters from the pool; others can get the same letters. Build a team of Pokémon that start with your letters. Closed team sheets, bring 6 pick 4." \
  --data-urlencode $'rewards=1st: 150m CobbleDollars + 5 Gold Caps\n2nd: 100m CobbleDollars + 3 Gold Caps\n3rd: 50m CobbleDollars + 3 Silver Caps' \
  --data-urlencode "private_note=Room name and password are posted here a few hours before the start."
for p in Ash Misty Brock; do login $p; post $p /e/alphabet-draw/entry -d action=join; draw $p '{"slug":"alphabet-draw","action":"roll"}' >/dev/null; done
login Dawn; post Dawn /e/alphabet-draw/entry -d action=join
# Monotype: 7 players, Swiss 3 rounds + top 4
post Grant /new -d "name=Draft+Monotype&slug=draft-monotype&preset=monotype&tz=300&starts=2026-12-20T19:00&closes=2026-12-19T23:00"
post Grant /e/draft-monotype/manage -d "action=rules&format=Monotype+singles&sheets=open&btype=swiss&bestOf=3&seeding=random&swissRounds=3&topCut=4&dkind=types&dcount=2&dkeep=1&dunique=on&tsize=6&trestricted=-1&tlevel=100&tspecies=on&titem=on&tbans=&tbanmoves=&tbanabilities=&dredraw=&dpool=$(python3 -c "print('&'.join('dtypes='+t for t in 'Normal Fire Water Electric Grass Ice Fighting Poison Ground Flying Psychic Bug Rock Ghost Dragon Dark Steel Fairy'.split()))")"
post Grant /e/draft-monotype/manage -d "action=status&to=open"
for p in Ash Misty Brock Dawn Iris Cilan Serena; do login $p; post $p /e/draft-monotype/entry -d action=join
  draw $p '{"slug":"draft-monotype","action":"roll"}' >/dev/null; d=$(draw $p '{"slug":"draft-monotype","action":"reveal"}'); t=$(echo "$d" | python3 -c "import json,sys;print(json.load(sys.stdin)['draw']['drawn'][0])")
  draw $p "{\"slug\":\"draft-monotype\",\"action\":\"pick\",\"chosen\":[\"$t\"]}" >/dev/null
  node scripts/mkteam-type.mjs $t > $C/team.txt; post $p /e/draft-monotype/entry -d action=team --data-urlencode team@$C/team.txt; done
post Grant /e/draft-monotype/manage -d "action=status&to=closed"
post Grant /e/draft-monotype/manage -d "action=start&onlyLegal=on"
echo "seeded"
