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

PG_BIN="$(brew --prefix postgresql@17)/bin"
URL="${DATABASE_URL:-postgresql://cortexgate@127.0.0.1:5433/cortexgate}"

echo "WARNING: restoring $1 overwrites existing rows in $URL" >&2
"$PG_BIN/psql" -v ON_ERROR_STOP=1 -d "$URL" -f "$1"
