#!/usr/bin/env bash
# Dump MySQL database to backups/ and keep the last 14 days.
# Usage: bash scripts/backup.sh   (or add to crontab: 0 3 * * * /path/to/scripts/backup.sh)
set -e
cd "$(dirname "$0")/.."
set -a
[ -f .env ] && . ./.env
set +a
mkdir -p backups
STAMP=$(date +%Y%m%d-%H%M%S)
OUT="backups/${DB_NAME:-overseas_store}-${STAMP}.sql.gz"
mysqldump --single-transaction --quick --routines --triggers \
  -h "${DB_HOST:-127.0.0.1}" -P "${DB_PORT:-3306}" \
  -u "${DB_USER:-store_app}" "-p${DB_PASSWORD}" \
  "${DB_NAME:-overseas_store}" | gzip > "$OUT"
find backups -name '*.sql.gz' -type f -mtime +14 -delete
echo "[backup] created $OUT"
