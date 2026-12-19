#!/usr/bin/env bash
# update-production.sh
# Menarik commit terbaru dari GitHub, migrasi skema DB, rebuild, dan restart service.
# Dipanggil dari tombol "Update Production Sekarang" di /admin atau manual di server.

set -euo pipefail

BRANCH="${GITHUB_BRANCH:-main}"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOG_FILE="${APP_DIR}/update.log"

exec >> "$LOG_FILE" 2>&1

echo "=== [update] Dimulai: $(date -Iseconds) (branch: ${BRANCH}) ==="
cd "$APP_DIR"

# 1. Tarik perubahan terbaru secara aman (fast-forward only)
git fetch origin "$BRANCH"
git pull --ff-only origin "$BRANCH"

# 2. Install dependency, regenerate Prisma Client, push skema DB
pnpm install --frozen-lockfile --ignore-scripts
pnpm db:generate
pnpm db:push

# 3. Build ulang Next.js production
pnpm build

# 4. Restart service sesuai env RESTART_CMD (default: pm2 restart msp-portal)
RESTART_CMD="${RESTART_CMD:-pm2 restart msp-portal}"
echo "[update] Restarting service: ${RESTART_CMD}"
eval "$RESTART_CMD"

echo "=== [update] Selesai: $(date -Iseconds) ==="
