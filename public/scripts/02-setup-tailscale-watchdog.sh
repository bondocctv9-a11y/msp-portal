#!/usr/bin/env bash
# 02-setup-tailscale-watchdog.sh
# Setup Tailscale VPN BGN + systemd watchdog auto-reconnect (cek tiap 2 menit)

set -euo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "[ERROR] Jalankan dengan sudo: sudo bash $0"
  exit 1
fi

echo "=== [1/3] Setup Tailscale VPN BGN ==="
if ip link show tailscale0 >/dev/null 2>&1; then
  echo "[INFO] Interface tailscale0 sudah terpasang. Melewati installer VPN."
else
  echo "[INFO] Menjalankan installer resmi: https://vpn-cctv.bgn.go.id/setup-linux"
  echo "       Siapkan Site ID dan Email Kepala SPPG."
  curl -fsSL https://vpn-cctv.bgn.go.id/setup-linux | bash
fi

echo "=== [2/3] Pasang script sppg-net-watchdog ==="
cat >/usr/local/bin/sppg-net-watchdog.sh <<'EOF'
#!/usr/bin/env bash
set -u

LOG_TAG="sppg-net-watchdog"

# 1. Pastikan tailscaled aktif dan terhubung ke server BGN
if ! systemctl is-active --quiet tailscaled; then
  logger -t "$LOG_TAG" "tailscaled mati, mencoba restart..."
  systemctl restart tailscaled
  sleep 5
fi

if ! ping -c 2 -W 3 argus-core-sipgn.bgn.go.id >/dev/null 2>&1; then
  logger -t "$LOG_TAG" "Ping ke argus-core-sipgn.bgn.go.id gagal, restart tailscaled..."
  systemctl restart tailscaled
  sleep 5
fi

# 2. Pastikan onvif-agent aktif jika sudah terinstal
if systemctl list-unit-files | grep -q '^onvif-agent.service'; then
  if ! systemctl is-active --quiet onvif-agent; then
    logger -t "$LOG_TAG" "onvif-agent.service mati, mencoba restart..."
    systemctl restart onvif-agent
  fi
fi
EOF
chmod +x /usr/local/bin/sppg-net-watchdog.sh

echo "=== [3/3] Aktifkan systemd timer (setiap 2 menit) ==="
cat >/etc/systemd/system/sppg-net-watchdog.service <<'EOF'
[Unit]
Description=CCTV-SPPG Network & Agent Watchdog
After=network-online.target tailscaled.service

[Service]
Type=oneshot
ExecStart=/usr/local/bin/sppg-net-watchdog.sh
EOF

cat >/etc/systemd/system/sppg-net-watchdog.timer <<'EOF'
[Unit]
Description=Run CCTV-SPPG Watchdog every 2 minutes

[Timer]
OnBootSec=1min
OnUnitActiveSec=2min
Unit=sppg-net-watchdog.service

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable --now sppg-net-watchdog.timer
echo "[OK] Watchdog aktif. Cek status: systemctl list-timers sppg-net-watchdog.timer"
