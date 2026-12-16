#!/usr/bin/env bash
# Sourced by the capture scripts: loads scripts/screenshots/.env without overriding variables already set.
ENV_FILE="$(dirname "${BASH_SOURCE[0]}")/.env"
if [[ -f "$ENV_FILE" ]]; then
  while IFS="=" read -r key value || [[ -n "$key" ]]; do
    [[ -z "$key" || "$key" == \#* ]] && continue
    [[ -z "${!key:-}" ]] && export "$key=$value"
  done < "$ENV_FILE"
fi

require_vars() {
  local missing=0
  for name in "$@"; do
    if [[ -z "${!name:-}" ]]; then
      echo "Missing env var $name (set it or add it to $ENV_FILE)" >&2
      missing=1
    fi
  done
  return $missing
}
