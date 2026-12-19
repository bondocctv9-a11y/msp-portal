# Panduan Deployment Server On-Premise — MSP Portal CCTV-SPPG

## 1. Persiapan Environment Produksi

Salin `.env.example` menjadi `.env` dan wajib ubah nilai berikut:
- `DATABASE_URL` (gunakan password PostgreSQL kuat)
- `SESSION_SECRET` (string acak minimal 32 karakter)
- `CRON_SECRET` (string acak untuk memanggil endpoint `/api/system/evaluate-heartbeats`)
- Opsional notifikasi: `WA_GATEWAY_URL`, `WA_GATEWAY_TOKEN`, `WA_TARGET_GROUP` atau `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`.

## 2. Opsi A — Docker Compose (Direkomendasikan di Server Linux)

```bash
docker compose up -d --build
# Push skema database & seed awal (hanya sekali saat instalasi pertama)
docker compose exec app npx prisma db push
```

## 3. Opsi B — Tanpa Docker (Node.js 22+ & PostgreSQL 16/17)

```bash
pnpm install --frozen-lockfile
pnpm db:generate
pnpm db:push
pnpm build
pnpm start
```

Disarankan menjalankan `pnpm start` di balik **PM2** atau **systemd**, serta reverse proxy **Caddy/Nginx** dengan HTTPS (atau akses internal melalui VPN Tailscale).

## 4. Jadwal Cron Otomatis (Wajib di Server Produksi)

```cron
# Evaluasi heartbeat stale setiap 5 menit
*/5 * * * * curl -fsS -X POST -H "x-cron-secret: $CRON_SECRET" http://127.0.0.1:3001/api/system/evaluate-heartbeats >/dev/null

# Backup PostgreSQL setiap hari pukul 02:00 (rotasi 14 hari)
0 2 * * * DATABASE_URL="$DATABASE_URL" /opt/msp-portal/scripts/backup-db.sh

# Bersihkan TelemetrySnapshot > 90 hari & session kedaluwarsa setiap Minggu 03:00
0 3 * * 0 cd /opt/msp-portal && pnpm cleanup:snapshots
```

Untuk backup manual di **Windows**:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\backup-db.ps1
```

## 5. Alur Update via GitHub (1-Klik dari `/admin`)

1. Di **laptop lokal (development)**:
   ```bash
   git add .
   git commit -m "feat: deskripsi perubahan"
   git push origin main
   ```
2. Di **server production**:
   - Pastikan `.env` di server memiliki:
     ```env
     ENABLE_SELF_UPDATE="true"
     GITHUB_BRANCH="main"
     RESTART_CMD="pm2 restart msp-portal"
     ```
   - Pastikan `scripts/update-production.sh` executable (`chmod +x scripts/update-production.sh`).
   - Buka `/admin` → tab **Sistem & Update** → klik **Cek Update GitHub**.
   - Jika ada commit baru, akan muncul daftar perubahan dan tombol **Update Production Sekarang** (menjalankan `git pull --ff-only`, `pnpm install`, `prisma db push`, `pnpm build`, dan restart service). Log tampil di bagian bawah kartu (`update.log`).

## 6. Menghubungkan Mini PC SPPG (`golden-image/`)

Pada setiap unit Mini PC SPPG, buat token melalui menu **Admin & Provisioning** (`/admin`) lalu jalankan:
```bash
sudo bash scripts/03-install-telemetry-agent.sh \
  --sppg-id "SPPG-XXXX" \
  --sppg-name "Nama SPPG" \
  --yayasan "Nama Yayasan" \
  --api-url "https://<domain-atau-ip-server-msp>/api/telemetry" \
  --api-token "<TOKEN_DARI_ADMIN>" \
  --nvr-ip "192.168.1.100"
```
