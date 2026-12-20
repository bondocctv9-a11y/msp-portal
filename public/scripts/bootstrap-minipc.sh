#!/usr/bin/env bash
# bootstrap-minipc.sh — All-in-one installer untuk Mini PC Ubuntu CCTV-SPPG
# Tidak mengandung secret apapun; semua kredensial dikirim via argumen CLI.
# Contoh:
#   wget -qO- https://msp.fastkho.online/api/provisioning/bootstrap | sudo bash -s -- \
#     --sppg-id "SPPG-JKT-001" --sppg-name "SPPG Kebon Sirih" --yayasan "Yayasan" \
#     --api-url "https://msp.fastkho.online/api/telemetry" --api-token "TOKEN" \
#     --nvr-ip "192.168.1.100"

set -euo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "[ERROR] Jalankan dengan sudo: ... | sudo bash -s -- ..."
  exit 1
fi

SPPG_ID=""
SPPG_NAME=""
YAYASAN_NAME=""
API_URL=""
API_TOKEN=""
NVR_IP=""
NVR_RTSP_PORT="554"
BASE_URL="https://msp.fastkho.online"

# Opsional: metrik tambahan v2
CAMERA_ACTIVE_COUNT=""
NVR_RETENTION_DAYS=""
SPEED_DOWN_MBPS=""
SPEED_UP_MBPS=""

# Opsional: WireGuard remote support (wg0 — auto-register ke portal MSP)
NO_WG=false
WG_IP=""
WG_SERVER_PUB=""
WG_ENDPOINT=""
WG_SUBNET="10.200.0.0/24"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --sppg-id) SPPG_ID="$2"; shift 2 ;;
    --sppg-name) SPPG_NAME="$2"; shift 2 ;;
    --yayasan) YAYASAN_NAME="$2"; shift 2 ;;
    --api-url) API_URL="$2"; shift 2 ;;
    --api-token|--token) API_TOKEN="$2"; shift 2 ;;
    --nvr-ip) NVR_IP="$2"; shift 2 ;;
    --nvr-rtsp-port) NVR_RTSP_PORT="$2"; shift 2 ;;
    --base-url) BASE_URL="$2"; shift 2 ;;
    --camera-count) CAMERA_ACTIVE_COUNT="$2"; shift 2 ;;
    --retention-days) NVR_RETENTION_DAYS="$2"; shift 2 ;;
    --speed-down) SPEED_DOWN_MBPS="$2"; shift 2 ;;
    --speed-up) SPEED_UP_MBPS="$2"; shift 2 ;;
    --no-wg) NO_WG=true; shift ;;
    --wg-ip) WG_IP="$2"; shift 2 ;;
    --wg-server-pub) WG_SERVER_PUB="$2"; shift 2 ;;
    --wg-endpoint) WG_ENDPOINT="$2"; shift 2 ;;
    --wg-subnet) WG_SUBNET="$2"; shift 2 ;;
    *) echo "[WARN] Argumen diabaikan: $1"; shift ;;
  esac
done

if [[ -z "$SPPG_ID" || -z "$API_URL" || -z "$API_TOKEN" ]]; then
  echo "[ERROR] Wajib isi --sppg-id, --api-url, dan --api-token."
  exit 1
fi

# Turunkan BASE_URL otomatis dari API_URL bila tidak di-override
if [[ -n "$API_URL" ]]; then
  DERIVED_BASE="$(echo "$API_URL" | sed -E 's|(https?://[^/]+).*|\1|')"
  [[ -n "$DERIVED_BASE" ]] && BASE_URL="$DERIVED_BASE"
fi

echo "=== [1/5] Memeriksa dependensi dasar ==="
NEED_PKGS=()
for cmd in curl wget jq ping; do
  command -v "$cmd" >/dev/null 2>&1 || NEED_PKGS+=("$cmd")
done
if [[ "$NO_WG" != true ]] && ! command -v wg >/dev/null 2>&1; then
  NEED_PKGS+=("wireguard")
fi
if [[ ${#NEED_PKGS[@]} -gt 0 ]]; then
  apt-get update -y -qq
  # ping package name di Ubuntu adalah iputils-ping
  INSTALL_LIST=()
  for p in "${NEED_PKGS[@]}"; do
    [[ "$p" == "ping" ]] && INSTALL_LIST+=("iputils-ping") || INSTALL_LIST+=("$p")
  done
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "${INSTALL_LIST[@]}"
fi
echo "[OK] Dependensi siap."

echo "=== [2/5] Mengunduh sppg-telemetry-agent.sh terbaru ==="
AGENT_URL="${BASE_URL%/}/api/provisioning/agent"
curl -fsSL "$AGENT_URL" -o /usr/local/bin/sppg-telemetry-agent.sh
chmod 755 /usr/local/bin/sppg-telemetry-agent.sh
echo "[OK] Agen terpasang di /usr/local/bin/sppg-telemetry-agent.sh"

echo "=== [3/5] Menyimpan konfigurasi SPPG ==="
cat >/etc/sppg-telemetry.env <<EOF
SPPG_ID="${SPPG_ID}"
SPPG_NAME="${SPPG_NAME:-$SPPG_ID}"
YAYASAN_NAME="${YAYASAN_NAME:-Yayasan Mitra}"
API_URL="${API_URL}"
API_TOKEN="${API_TOKEN}"
NVR_IP="${NVR_IP}"
NVR_RTSP_PORT="${NVR_RTSP_PORT}"
EOF
chmod 600 /etc/sppg-telemetry.env

if [[ -n "$CAMERA_ACTIVE_COUNT" || -n "$NVR_RETENTION_DAYS" || -n "$SPEED_DOWN_MBPS" || -n "$SPEED_UP_MBPS" ]]; then
  cat >/etc/sppg-telemetry-metrics.env <<EOF
CAMERA_ACTIVE_COUNT="${CAMERA_ACTIVE_COUNT}"
NVR_RETENTION_DAYS="${NVR_RETENTION_DAYS}"
SPEED_DOWN_MBPS="${SPEED_DOWN_MBPS}"
SPEED_UP_MBPS="${SPEED_UP_MBPS}"
EOF
  chmod 600 /etc/sppg-telemetry-metrics.env
fi

# Buat template kosong /etc/sppg-cameras.conf bila belum ada
if [[ ! -f /etc/sppg-cameras.conf ]]; then
  cat >/etc/sppg-cameras.conf <<'EOF'
# Opsional: daftar IP lokal kamera untuk TCP probe per kamera (Zero-Video-Access)
# Format: CAM-01=192.168.1.11  atau  CAM-01=192.168.1.11:554
# Hapus tanda # di bawah untuk mengaktifkan:
# CAM-01=192.168.1.11
# CAM-02=192.168.1.12
EOF
  chmod 644 /etc/sppg-cameras.conf
fi
echo "[OK] Konfigurasi tersimpan."

echo "=== [4/5] Mengaktifkan systemd timer telemetri (tiap 1 menit) ==="
cat >/etc/systemd/system/sppg-telemetry.service <<'EOF'
[Unit]
Description=CCTV-SPPG Zero-Video-Access Telemetry Agent
After=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/bin/sppg-telemetry-agent.sh
EOF

cat >/etc/systemd/system/sppg-telemetry.timer <<'EOF'
[Unit]
Description=Send CCTV-SPPG Health Telemetry every 1 minute

[Timer]
OnBootSec=45s
OnUnitActiveSec=1min
Unit=sppg-telemetry.service

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable --now sppg-telemetry.timer
systemctl start sppg-telemetry.service || echo "[WARN] Heartbeat pertama gagal — cek koneksi & token."
echo "[OK] Timer sppg-telemetry aktif."

echo "=== [5/5] Auto-Register & Aktivasi WireGuard (wg0) ==="
if [[ "$NO_WG" == true ]]; then
  echo "[SKIP] WireGuard dilewati (--no-wg)."
else
  mkdir -p /etc/wireguard
  if [[ ! -f /etc/wireguard/wg0.key ]]; then
    wg genkey | tee /etc/wireguard/wg0.key | wg pubkey > /etc/wireguard/wg0.pub
    chmod 600 /etc/wireguard/wg0.key
  fi
  WG_PRIV="$(cat /etc/wireguard/wg0.key)"
  WG_PUB="$(cat /etc/wireguard/wg0.pub)"

  # Auto-register public key ke portal MSP untuk mendapatkan IP & config server
  if [[ -z "$WG_IP" || -z "$WG_SERVER_PUB" || -z "$WG_ENDPOINT" ]]; then
    REG_URL="${BASE_URL%/}/api/provisioning/wg-register"
    REG_RESP="$(curl -fsSL -X POST \
      -H "Content-Type: application/json" \
      -H "X-SPPG-Token: ${API_TOKEN}" \
      -d "{\"sppgId\":\"${SPPG_ID}\",\"wgPublicKey\":\"${WG_PUB}\"}" \
      "$REG_URL" || true)"
    if [[ -n "$REG_RESP" ]] && echo "$REG_RESP" | jq -e '.ok == true' >/dev/null 2>&1; then
      WG_IP="$(echo "$REG_RESP" | jq -r '.wgIp')"
      WG_SERVER_PUB="$(echo "$REG_RESP" | jq -r '.wgServerPub')"
      WG_ENDPOINT="$(echo "$REG_RESP" | jq -r '.wgEndpoint')"
      WG_SUBNET="$(echo "$REG_RESP" | jq -r '.wgSubnet')"
      echo "[OK] Terdaftar otomatis di portal MSP dengan IP ${WG_IP}."
    else
      echo "[WARN] Gagal auto-register WireGuard: ${REG_RESP}"
    fi
  fi

  if [[ -n "$WG_IP" && -n "$WG_SERVER_PUB" && -n "$WG_ENDPOINT" ]]; then
    if [[ "$WG_IP" == 10.128.* ]]; then
      echo "[ERROR] WG_IP tidak boleh di subnet 10.128.*.* (milik Tailscale BGN)!"
      exit 1
    fi
    cat >/etc/wireguard/wg0.conf <<EOF
[Interface]
Address = ${WG_IP}/32
PrivateKey = ${WG_PRIV}

[Peer]
PublicKey = ${WG_SERVER_PUB}
Endpoint = ${WG_ENDPOINT}
# Hanya routing ke subnet internal MSP (TIDAK mengganggu tailscale0 BGN)
AllowedIPs = ${WG_SUBNET}
PersistentKeepalive = 25
EOF
    chmod 600 /etc/wireguard/wg0.conf
    systemctl enable wg-quick@wg0 >/dev/null 2>&1 || true
    systemctl restart wg-quick@wg0 || echo "[WARN] wg-quick@wg0 belum aktif."
    echo "[OK] WireGuard wg0 aktif (${WG_IP} -> ${WG_ENDPOINT})."
    # Kirim heartbeat ulang agar status wgOk langsung tercatat
    /usr/local/bin/sppg-telemetry-agent.sh || true
  fi
fi

echo ""
echo "======================================================"
echo " SELESAI! Mini PC ${SPPG_ID} terhubung ke ${API_URL}"
echo " Cek status: sudo systemctl status sppg-telemetry.timer"
echo " Uji manual: sudo /usr/local/bin/sppg-telemetry-agent.sh"
echo "======================================================"
