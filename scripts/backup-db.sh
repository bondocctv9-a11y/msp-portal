#!/usr/bin/env bash
# Backup otomatis PostgreSQL msp_portal dengan kompresi gzip dan rotasi file.
# Pemakaian di cron Linux:
#   0 2 * * * DATABASE_URL="postgresql://..." /opt/msp-portal/scripts/backup-db.sh

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/msp-portal}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/msp_portal_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"

if [[ -n "${DATABASE_URL:-}" ]]; then
  pg_dump "${DATABASE_URL}" | gzip > "${OUT_FILE}"
else
  pg_dump -h "${PGHOST:-localhost}" -p "${PGPORT:-5432}" -U "${PGUSER:-postgres}" "${PGDATABASE:-msp_portal}" | gzip > "${OUT_FILE}"
fi

echo "[backup] Selesai: ${OUT_FILE}"

# Hapus backup lebih lama dari RETENTION_DAYS
find "${BACKUP_DIR}" -name "msp_portal_*.sql.gz" -type f -mtime +"${RETENTION_DAYS}" -delete
echo "[backup] Rotasi backup > ${RETENTION_DAYS} hari selesai."
