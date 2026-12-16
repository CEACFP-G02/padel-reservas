#!/usr/bin/env bash
# Seeds the production backend with demo courts, schedules and team accounts.
# Run from the repo root: bash seed_prod.sh
set -euo pipefail
API="https://padel-api-637962699210.europe-west1.run.app/api/v1"
PASS='Owner1234!'

post() { curl -s -X POST "$API$1" -H 'Content-Type: application/json' ${TOKEN:+-H "Authorization: Bearer $TOKEN"} -d "$2"; echo; }
put()  { curl -s -X PUT  "$API$1" -H 'Content-Type: application/json' -H "Authorization: Bearer $TOKEN" -d "$2"; echo; }

echo "== Team accounts (all password $PASS)"
for u in "Víctor Zugadi:victor" "Gabriel Agache:gabriel" "María Dolores Ramírez:maria" "Alejandro Jiménez:alejandro"; do
  name="${u%%:*}"; slug="${u##*:}"
  post /auth/register "{\"name\":\"$name\",\"email\":\"$slug@padel.test\",\"password\":\"$PASS\"}"
  post /auth/register "{\"name\":\"$name (cliente)\",\"email\":\"$slug.cliente@padel.test\",\"password\":\"$PASS\"}"
done

echo "== Owner login"
TOKEN=$(curl -s -X POST "$API/auth/login" -H 'Content-Type: application/json' \
  -d "{\"email\":\"owner@padel.test\",\"password\":\"$PASS\"}" | python3 -c 'import sys,json;print(json.load(sys.stdin)["accessToken"])')

echo "== Courts + schedules"
week='[{"day":"MONDAY","open":"08:00","close":"22:00"},{"day":"TUESDAY","open":"08:00","close":"22:00"},{"day":"WEDNESDAY","open":"08:00","close":"22:00"},{"day":"THURSDAY","open":"08:00","close":"22:00"},{"day":"FRIDAY","open":"08:00","close":"22:00"},{"day":"SATURDAY","open":"09:00","close":"21:00"},{"day":"SUNDAY","open":"09:00","close":"14:00"}]'
while IFS='|' read -r name type indoor slot price; do
  id=$(post /courts "{\"name\":\"$name\",\"type\":\"$type\",\"indoor\":$indoor,\"active\":true}" | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])')
  put "/courts/$id/schedule" "{\"slotMinutes\":$slot,\"price\":$price,\"weekdays\":$week}" >/dev/null
  echo "  $name (id $id): $price €/turno, $slot min"
done <<'EOF'
PC-01|GLASS|true|60|14.00
PC-02|GLASS|true|60|14.00
PC-03|GLASS|true|90|16.00
PE-01|WALL|false|60|12.00
PE-02|WALL|false|60|12.00
EOF

echo
echo "Done. Now promote the owner accounts (SQL below) and run the history seeder."
