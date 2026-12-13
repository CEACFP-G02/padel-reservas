#!/usr/bin/env bash
# Runs the Maestro capture flows in order and moves the PNGs to docs/screenshots/mobile/.
# Needs: backend on API_URL, an Android emulator with the app installed, CLIENT_EMAIL / CLIENT_PASSWORD.
# Optional: CLUB_ID / CLUB_NAME, the club to capture (default: the default club, Barcelona); the app asks for it
# only when the client belongs to several clubs.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
OUT="$ROOT/docs/screenshots/mobile"
API_URL="${API_URL:-http://localhost:8080/api/v1}"
MAESTRO="${MAESTRO:-$(command -v maestro || echo "$HOME/.maestro/bin/maestro")}"
ADB="${ADB:-$(command -v adb || echo "$HOME/Android/Sdk/platform-tools/adb")}"
CLUB_NAME="${CLUB_NAME:-Barcelona}"
CLUB_HEADER=()
[[ -n "${CLUB_ID:-}" ]] && CLUB_HEADER=(-H "X-Club-Id: $CLUB_ID")

source "$ROOT/scripts/screenshots/env.sh"
require_vars CLIENT_EMAIL CLIENT_PASSWORD

"$ADB" devices | grep -qw device$ || { echo "No Android device/emulator attached" >&2; exit 1; }

MONTHS=(enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre)

# "17 de noviembre" + how many "Next month" taps the calendar needs to show that date.
day_label() { echo "$(date -d "$1" +%-d) de ${MONTHS[$(( $(date -d "$1" +%-m) - 1 ))]}"; }
months_ahead() {
  local from to
  from=$(( $(date +%Y) * 12 + $(date +%-m) ))
  to=$(( $(date -d "$1" +%Y) * 12 + $(date -d "$1" +%-m) ))
  echo $(( to - from ))
}

TOKEN=$(curl -sf -H 'Content-Type: application/json' \
  -d "$(jq -n --arg e "$CLIENT_EMAIL" --arg p "$CLIENT_PASSWORD" '{email:$e,password:$p}')" \
  "$API_URL/auth/login" | jq -r .accessToken)
availability() {
  curl -sf -H "Authorization: Bearer $TOKEN" "${CLUB_HEADER[@]}" "$API_URL/availability?date=$1&courts=$2"
}

# CAP-10/12/13: first day from tomorrow with free slots for one court.
for offset in $(seq 1 30); do
  SEARCH_DATE=$(date -d "+$offset day" +%F)
  [[ $(availability "$SEARCH_DATE" 1 | jq .available) == true ]] && break
done

# CAP-11: first (day, courts) without room that still proposes nearby days.
FULL_DATE=""
for offset in $(seq 0 60); do
  for courts in 1 2 3 4; do
    day=$(date -d "+$offset day" +%F)
    if availability "$day" "$courts" | jq -e '.available == false and (.alternativeDays | length > 0)' >/dev/null; then
      FULL_DATE=$day FULL_COURTS=$courts
      break 2
    fi
  done
done
if [[ -z "$FULL_DATE" ]]; then
  echo "No day without room (with nearby days) in the next 60 days." >&2
  echo "Create one through the owner UI with: (cd web && npm run screenshots:prepare)" >&2
  exit 1
fi
(( $(months_ahead "$FULL_DATE") <= 2 )) || { echo "$FULL_DATE is too far ahead for _pick-date.yaml" >&2; exit 1; }
echo "Search day: $SEARCH_DATE · full day: $FULL_DATE with $FULL_COURTS court(s)"

ENV_ARGS=(
  -e "CLIENT_EMAIL=$CLIENT_EMAIL" -e "CLIENT_PASSWORD=$CLIENT_PASSWORD" -e "CLUB_NAME=$CLUB_NAME"
  -e "SEARCH_DAY_LABEL=$(day_label "$SEARCH_DATE")" -e "SEARCH_MONTHS_AHEAD=$(months_ahead "$SEARCH_DATE")"
  -e "FULL_DAY_LABEL=$(day_label "$FULL_DATE")" -e "FULL_MONTHS_AHEAD=$(months_ahead "$FULL_DATE")"
  -e "FULL_COURTS=$FULL_COURTS"
)

mkdir -p "$OUT"
RUN_DIR=$(mktemp -d)
trap 'rm -rf "$RUN_DIR"' EXIT
cd "$HERE"
# Optional args: a subset of flows (e.g. CAP-12-confirmacion-reserva.yaml) to re-run; the app must be logged in.
FLOWS=("$@")
[[ ${#FLOWS[@]} -gt 0 ]] || FLOWS=(CAP-*.yaml)
for flow in "${FLOWS[@]}"; do
  name="${flow%.yaml}"
  echo "== $name"
  "$MAESTRO" test --test-output-dir "$RUN_DIR" "${ENV_ARGS[@]}" "$flow"
  png=$(find "$RUN_DIR" -name "$name.png" -print -quit)
  [[ -n "$png" ]] || { echo "$name.png was not produced" >&2; exit 1; }
  mv -f "$png" "$OUT/$name.png"
done
echo "Screenshots in $OUT"
