#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "$#" -lt 1 ] || [ -z "$1" ]; then
  echo "usage: $0 <dump.sql>" >&2
  exit 1
fi
if [ ! -f "$1" ]; then
  echo "no such file: $1" >&2
  exit 1
fi

DUMP_FILE="$1"
PG_BIN="$(brew --prefix postgresql@17)/bin"
URL="${DATABASE_URL:-postgresql://cortexgate@127.0.0.1:5433/cortexgate}"
ENV_TAG="${CORTEXGATE_ENV:-local}"

# Cross-environment guardrail: block restoring production dumps into staging and vice versa.
if [ "$ENV_TAG" = "staging" ] || [ "$ENV_TAG" = "stg" ]; then
  if printf "%s" "$URL" | grep -qiE "(^|[._/-])prod(uction)?([._/-]|$|\?)"; then
    echo "BLOCKED: Refusing to restore into production-named database from staging context." >&2
    exit 1
  fi
  if printf "%s" "$DUMP_FILE" | grep -qiE "(^|[._/-])prod(uction)?([._/-]|$)"; then
    echo "BLOCKED: Refusing to restore production dump ($DUMP_FILE) into staging without sanitization." >&2
    exit 1
  fi
  if [ "${CONFIRM_DB_RESTORE:-}" != "yes" ]; then
    echo "BLOCKED: Set CONFIRM_DB_RESTORE=yes to overwrite the staging database ($URL)." >&2
    exit 1
  fi
elif [ "$ENV_TAG" = "production" ] || [ "$ENV_TAG" = "prod" ]; then
  if printf "%s" "$DUMP_FILE" | grep -qiE "(^|[._/-])(staging|stg)([._/-]|$)"; then
    echo "BLOCKED: Refusing to restore staging dump ($DUMP_FILE) into production." >&2
    exit 1
  fi
  if [ "${CONFIRM_DB_RESTORE:-}" != "yes" ]; then
    echo "BLOCKED: Set CONFIRM_DB_RESTORE=yes to overwrite production ($URL)." >&2
    exit 1
  fi
fi

echo "WARNING: restoring $DUMP_FILE overwrites existing rows in $URL [env=${ENV_TAG}]" >&2
"$PG_BIN/psql" -v ON_ERROR_STOP=1 -d "$URL" -f "$DUMP_FILE"
