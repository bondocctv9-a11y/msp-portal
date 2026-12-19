# Roadmap Pengembangan — MSP Portal CCTV-SPPG (`msp-portal`)

Dokumen ini menjadi acuan terstruktur pengembangan aplikasi **Managed Service CCTV-SPPG** agar setiap modul, skema database, API, dan antarmuka tetap konsisten serta patuh pada **Kepka BGN No. 63573 Tahun 2026** (SK 63273/2026) dan **Panduan Teknis CCTV Versi 4.3**.

---

## Ringkasan Status

| Fase | Fokus Utama | Status |
| :--- | :--- | :--- |
| **Fase 1** | Fondasi Next.js, DB PostgreSQL, RBAC, Telemetry API & UI Inti | **Selesai** |
| **Fase 2** | Penguatan Telemetri, Grafik Historis, User Management & Auto-Polling | **Selesai** |
| **Fase 3** | Ticketing SLA `< 48 Jam`, Spare-Part Pool (Loaner) & Notifikasi Alert | **Selesai** |
| **Fase 4** | Logbook SK Tabel 6, Checklist 10 Area Kritis, BAST 8 Poin & Cetak PDF | **Selesai** |
| **Fase 5** | Hardening Keamanan, Retensi Data & Deployment Server On-Premise | **Selesai** |

---

## Fase 1 — Fondasi & Monitoring Inti *(Selesai)*

- Proyek Next.js (App Router, TypeScript, Tailwind CSS) di `msp-portal/`, port dev `3001`.
- Database lokal PostgreSQL `msp_portal` dengan Prisma ORM (`Tenant`, `User`, `Session`, `Sppg`, `TelemetrySnapshot`, `FleetAlert`, `AuditLog`).
- Autentikasi cookie `HttpOnly` berbasis tabel `Session` (`scrypt` password hashing).
- Multi-Tenant RBAC & isolasi data: `superadmin`, `teknisi`, `admin_sppg`, `kppg`.
- Endpoint `POST /api/telemetry` kompatibel dengan `golden-image/agent/sppg-telemetry-agent.sh` (*Zero-Video-Access*).
- Halaman utama: `/login`, `/fleet`, `/fleet/[sppgId]`, `/alerts`, `/admin` (Tenant, SPPG, Token Rotation, Audit Logs).
- Tema **Light Mode (BGN)** dan **NOC Dark Mode** *offline-safe*.

---

## Fase 2 — Penguatan Telemetri & Manajemen Armada *(Prioritas Berikutnya)*

1. **Uji E2E Telemetri & Simulator Heartbeat**:
   - Skrip uji lokal untuk mengirim payload `ONLINE`, `DEGRADED`, dan `OFFLINE` ke `POST /api/telemetry`.
   - Verifikasi isolasi RBAC antar role (`superadmin`, `teknisi`, `admin_sppg`, `kppg`).
2. **Evaluator Heartbeat Stale Otomatis (Background Worker/Cron)**:
   - Menandai SPPG menjadi `DEGRADED` (> 5 menit) / `OFFLINE` (> 15 menit) dan membuat `FleetAlert` kategori `HEARTBEAT_LOST` otomatis tanpa harus menunggu request halaman.
3. **Grafik Historis di `/fleet/[sppgId]`**:
   - Tren RTT SIPGN, penggunaan disk Mini PC, uptime, kamera aktif, dan histori status 24 jam–7 hari dari `TelemetrySnapshot`.
4. **Manajemen User RBAC (`/admin/users`)**:
   - CRUD akun user, aktivasi/nonaktif, reset password, serta penugasan `assignedClusters` / `assignedSppgIds` (teknisi) dan `tenantId` (client).
5. **Peningkatan UX Monitoring (`/fleet`)**:
   - Auto-refresh berkala (mis. setiap 30/60 detik dengan tombol pause), indikator waktu pembaruan terakhir, dan ekspor CSV laporan armada.
6. **Ekstensi Opsional Agen Mini PC (`v2`)**:
   - Tambah pelaporan metadata opsional (`cameraActiveCount`, `nvrRetentionDays`, `speedDownMbps`, `speedUpMbps`) dengan tetap menjaga prinsip **Zero-Video-Access**.

---

## Fase 3 — Operasional MSP: Ticketing SLA & Spare-Part Pool

1. **Modul Ticketing Gangguan & SLA `< 48 Jam`**:
   - Target SLA internal `< 48 jam` (lebih cepat dari batas sanksi SK `3x24 jam`).
   - Eskalasi satu klik dari `FleetAlert` menjadi tiket gangguan.
   - Pelacakan status: `OPEN` → `ASSIGNED` → `IN_PROGRESS` → `WAITING_PART` → `RESOLVED` → `CLOSED`.
   - Countdown SLA & catatan tindak lanjut teknisi.
2. **Modul Spare-Part Pool & Loaner Unit** *(internal MSP — tersembunyi dari `admin_sppg`)*:
   - Manajemen stok cadangan per klaster (`Kamera`, `NVR`, `Mini PC`, `Adaptor/PSU`, `PoE Switch`).
   - *Dispatch* & pengembalian unit *loaner* tiket menggunakan transaksi atomik PostgreSQL (`FOR UPDATE` + cek stok tersedia).
3. **Notifikasi Otomatis**:
   - Integrasi WhatsApp Gateway / Telegram / Email untuk alert `CRITICAL`, `HEARTBEAT_LOST`, dan peringatan mendekati batas SLA.

---

## Fase 4 — Kepatuhan KPPG, Logbook & BAST 8 Poin

1. **Logbook Pemeliharaan Digital (SK Tabel 6)**:
   - Form & jadwal untuk Kepala SPPG/Teknisi: *Harian*, *Mingguan*, *Bulanan*, dan *Per 6 Bulan*.
   - Riwayat verifikasi & catatan temuan.
2. **Checklist 10 Area Kritis**:
   - Pemetaan status kamera & penamaan ID (`CAM-01` s.d. `CAM-10+`) untuk 10 area wajib sesuai Kepka BGN 63573/2026.
3. **Draf BAST 8 Poin & Laporan Kepatuhan (Cetak PDF)**:
   - Halaman siap cetak (`@media print` selalu mode terang) untuk BAST 8 poin, rekap kesehatan armada bulanan KPPG, dan ekspor logbook.
4. **Wizard Onboarding Client End-to-End**:
   - Alur terpadu: Buat Tenant → Tambah SPPG → Buat Akun Client → Provisioning Mini PC → Verifikasi Telemetri → Cetak BAST → Go-Live.

---

## Fase 5 — Hardening & Deployment Server On-Premise

1. **Paket Deployment**:
   - `Dockerfile` (multi-stage Next.js standalone) + `docker-compose.yml` (`app`, `postgres`, `worker`, `caddy`/reverse proxy HTTPS).
   - Opsi panduan deployment non-Docker (Node.js + PM2/systemd + PostgreSQL).
2. **Keamanan & Keandalan Produksi**:
   - Rate-limiting pada `/api/auth/login` dan `/api/telemetry`.
   - Rotasi `SESSION_SECRET` & policy password.
   - Retensi/pembersihan otomatis `TelemetrySnapshot` lama (mis. > 90 hari) agar disk server tetap sehat.
   - Skrip backup otomatis PostgreSQL (`pg_dump` harian) & uji restore.
3. **Integrasi Lapangan**:
   - Hubungkan Mini PC dari `golden-image/` ke alamat server MSP (LAN / Tailscale / reverse proxy HTTPS).

---

## Aturan Konsistensi (Wajib Dipertahankan)

- **Zero-Video-Access**: Tidak pernah menyimpan/mengakses stream RTSP, snapshot gambar, atau password admin NVR/SIPGN.
- **Multi-Tenant Isolation**: Setiap endpoint API dan Server Component wajib memakai `buildSppgWhereForUser(user)`.
- **Auditability**: Setiap perubahan data sensitif (auth, tenant, user, SPPG, token, tiket, pool, logbook) wajib tercatat di `AuditLog`.
- **Offline-Safe**: Tidak mengandalkan CDN font/icon eksternal agar tetap berjalan mulus di server lokal MSP.
