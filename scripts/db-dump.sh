#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

PG_BIN="$(brew --prefix postgresql@17)/bin"
URL="${DATABASE_URL:-postgresql://cortexgate@127.0.0.1:5433/cortexgate}"
ENV_TAG="${CORTEXGATE_ENV:-local}"

mkdir -p backups
OUT="backups/cortexgate-${ENV_TAG}-$(date -u +%Y%m%dT%H%M%SZ).sql"

"$PG_BIN/pg_dump" --no-owner --no-privileges --clean --if-exists -d "$URL" -f "$OUT"
echo "wrote $OUT ($(wc -c < "$OUT" | tr -d ' ') bytes) [env=${ENV_TAG}]"
