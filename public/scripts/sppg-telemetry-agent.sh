#!/usr/bin/env bash
# sppg-telemetry-agent.sh (v2 - sinkron dengan msp-portal)
# Agen Telemetri Zero-Video-Access untuk Dashboard Multi-SPPG Yayasan / MSP
# TIDAK mengakses stream video, snapshot, atau kredensial admin NVR/SIPGN.

set -u

CONF_FILE="/etc/sppg-telemetry.env"
METRICS_FILE="/etc/sppg-telemetry-metrics.env"
CAMERAS_FILE="/etc/sppg-cameras.conf"

if [[ ! -f "$CONF_FILE" ]]; then
  echo "[ERROR] File konfigurasi $CONF_FILE belum ada."
  exit 1
fi
# shellcheck disable=SC1090
source "$CONF_FILE"

# Opsional: metrik kepatuhan tambahan yang diperbarui teknisi / cron speedtest
CAMERA_ACTIVE_COUNT="${CAMERA_ACTIVE_COUNT:-}"
NVR_RETENTION_DAYS="${NVR_RETENTION_DAYS:-}"
SPEED_DOWN_MBPS="${SPEED_DOWN_MBPS:-}"
SPEED_UP_MBPS="${SPEED_UP_MBPS:-}"
if [[ -f "$METRICS_FILE" ]]; then
  # shellcheck disable=SC1090
  source "$METRICS_FILE"
fi

# 1. Cek Tailscale interface & IP (10.128.*.*)
TAILSCALE_IP=$(ip -4 -o addr show dev tailscale0 2>/dev/null | awk '{print $4}' | cut -d/ -f1 || true)
if [[ -n "$TAILSCALE_IP" ]]; then
  TAILSCALE_OK=true
else
  TAILSCALE_OK=false
fi

# 1b. Cek WireGuard MSP interface & IP (wg0 — 10.200.*.*)
WG_IP=$(ip -4 -o addr show dev wg0 2>/dev/null | awk '{print $4}' | cut -d/ -f1 || true)
if [[ -n "$WG_IP" ]]; then
  WG_OK=true
else
  WG_OK=false
fi

# 2. Cek konektivitas ke server BGN (argus-core-sipgn.bgn.go.id)
PING_OUT=$(ping -c 3 -W 2 argus-core-sipgn.bgn.go.id 2>/dev/null || true)
if echo "$PING_OUT" | grep -q " 0% packet loss"; then
  SIPGN_REACHABLE=true
  RTT_MS=$(echo "$PING_OUT" | awk -F'/' 'END {print ($5 != "" ? $5 : 0)}')
else
  SIPGN_REACHABLE=false
  RTT_MS=0
fi

# 3. Cek status service onvif-agent
if systemctl is-active --quiet onvif-agent 2>/dev/null; then
  ONVIF_AGENT_OK=true
else
  ONVIF_AGENT_OK=false
fi

# 4. Cek ketersediaan port RTSP (554) NVR lokal (TCP handshake saja, TANPA tarik video)
NVR_REACHABLE=false
if [[ -n "${NVR_IP:-}" ]]; then
  if timeout 3 bash -c "cat < /dev/null > /dev/tcp/${NVR_IP}/${NVR_RTSP_PORT:-554}" 2>/dev/null; then
    NVR_REACHABLE=true
  fi
fi

# 4b. Opsional: latency ping ke IP NVR lokal (membedakan kabel LAN vs port RTSP hang)
NVR_RTT_MS=""
if [[ -n "${NVR_IP:-}" ]]; then
  NVR_PING=$(ping -c 2 -W 1 "${NVR_IP}" 2>/dev/null || true)
  if echo "$NVR_PING" | grep -q " 0% packet loss"; then
    NVR_RTT_MS=$(echo "$NVR_PING" | awk -F'/' 'END {print ($5 != "" ? $5 : "")}')
  fi
fi

# 5. Cek penggunaan disk, RAM, CPU load, suhu CPU, NTP sync & uptime Mini PC
DISK_USED_PCT=$(df -P / | awk 'NR==2 {gsub("%",""); print $5}')
RAM_USED_PCT=$(awk '/MemTotal/ {t=$2} /MemAvailable/ {a=$2} END {if (t>0) print int((t-a)*100/t)}' /proc/meminfo 2>/dev/null || echo "")
CPU_LOAD_1M=$(awk '{print $1}' /proc/loadavg 2>/dev/null || echo "")
CPU_TEMP_C=""
if [[ -r /sys/class/thermal/thermal_zone0/temp ]]; then
  RAW_TEMP=$(cat /sys/class/thermal/thermal_zone0/temp 2>/dev/null || echo "")
  if [[ "$RAW_TEMP" =~ ^[0-9]+$ ]]; then
    CPU_TEMP_C=$(awk -v t="$RAW_TEMP" 'BEGIN {printf "%.1f", t/1000}')
  fi
fi
NTP_SYNCED=""
if command -v timedatectl >/dev/null 2>&1; then
  NTP_VAL=$(timedatectl show -p NTPSynchronized --value 2>/dev/null || echo "")
  [[ "$NTP_VAL" == "yes" ]] && NTP_SYNCED="true"
  [[ "$NTP_VAL" == "no" ]] && NTP_SYNCED="false"
fi
UPTIME_SEC=$(awk '{print int($1)}' /proc/uptime)
KERNEL_VER=$(uname -r)

# 5b. Auto-sync daftar IP kamera dari portal MSP (fail-safe: pakai file lokal bila offline)
BASE_URL="$(echo "${API_URL}" | sed -E 's|(https?://[^/]+).*|\1|')"
SYNC_RESP=$(curl -fsS -m 5 -H "X-SPPG-Token: ${API_TOKEN}" "${BASE_URL}/api/provisioning/cameras?sppgId=${SPPG_ID}" 2>/dev/null || true)
if [[ -n "$SYNC_RESP" ]] && echo "$SYNC_RESP" | jq -e '.ok == true' >/dev/null 2>&1; then
  {
    echo "# Auto-synced dari ${BASE_URL} pada $(date -Iseconds)"
    echo "$SYNC_RESP" | jq -r '.cameras[] | "\(.code)=\(.ip)"'
  } > "${CAMERAS_FILE}.tmp"
  mv "${CAMERAS_FILE}.tmp" "$CAMERAS_FILE"
fi

# 5c. Opsional: Probe TCP per kamera dari /etc/sppg-cameras.conf (format: CAM-01=192.168.1.11[:554])
# ZERO-VIDEO-ACCESS: hanya TCP handshake singkat tanpa auth/RTSP stream.
CAMERAS_JSON="[]"
if [[ -f "$CAMERAS_FILE" ]]; then
  while IFS= read -r raw_line || [[ -n "$raw_line" ]]; do
    line="${raw_line%%#*}"
    line="$(echo "$line" | xargs)"
    [[ -z "$line" || "$line" != *=* ]] && continue
    cam_code="${line%%=*}"
    cam_target="${line#*=}"
    cam_code="$(echo "$cam_code" | xargs | tr '[:lower:]' '[:upper:]')"
    cam_target="$(echo "$cam_target" | xargs)"
    cam_ip="${cam_target%%:*}"
    cam_port="${cam_target#*:}"
    if [[ "$cam_port" == "$cam_ip" || -z "$cam_port" ]]; then
      cam_port="${CAM_DEFAULT_PORT:-554}"
    fi
    cam_ok=false
    if [[ -n "$cam_ip" ]] && timeout 2 bash -c "cat < /dev/null > /dev/tcp/${cam_ip}/${cam_port}" 2>/dev/null; then
      cam_ok=true
    fi
    CAMERAS_JSON=$(echo "$CAMERAS_JSON" | jq \
      --arg code "$cam_code" \
      --arg ip "$cam_ip" \
      --argjson reachable "$cam_ok" \
      '. + [{code: $code, ip: $ip, reachable: $reachable}]')
  done < "$CAMERAS_FILE"
fi

# 6. Susun payload JSON (metrik v1 + metrik opsional v2 + per-camera probe bila tersedia)
PAYLOAD=$(jq -n \
  --arg sppgId "${SPPG_ID}" \
  --arg sppgName "${SPPG_NAME:-$SPPG_ID}" \
  --arg yayasan "${YAYASAN_NAME:-Mitra}" \
  --arg tailscaleIp "${TAILSCALE_IP}" \
  --argjson tailscaleOk "${TAILSCALE_OK}" \
  --arg wgIp "${WG_IP}" \
  --argjson wgOk "${WG_OK}" \
  --argjson sipgnReachable "${SIPGN_REACHABLE}" \
  --argjson rttMs "${RTT_MS:-0}" \
  --argjson onvifAgentOk "${ONVIF_AGENT_OK}" \
  --argjson nvrReachable "${NVR_REACHABLE}" \
  --argjson diskUsedPct "${DISK_USED_PCT:-0}" \
  --arg ramUsedPct "${RAM_USED_PCT}" \
  --arg cpuLoad1m "${CPU_LOAD_1M}" \
  --arg cpuTempC "${CPU_TEMP_C}" \
  --arg ntpSynced "${NTP_SYNCED}" \
  --arg nvrRttMs "${NVR_RTT_MS}" \
  --argjson uptimeSec "${UPTIME_SEC:-0}" \
  --arg kernel "${KERNEL_VER}" \
  --arg timestamp "$(date -Iseconds)" \
  --arg camCount "${CAMERA_ACTIVE_COUNT}" \
  --arg retDays "${NVR_RETENTION_DAYS}" \
  --arg spDown "${SPEED_DOWN_MBPS}" \
  --arg spUp "${SPEED_UP_MBPS}" \
  --argjson cameras "${CAMERAS_JSON}" \
  '
  def optNum(s): if (s | test("^[0-9]+(\\.[0-9]+)?$")) then (s | tonumber) else null end;
  {
    sppgId: $sppgId,
    sppgName: $sppgName,
    yayasan: $yayasan,
    zeroVideoAccess: true,
    telemetry: (
      {
        tailscaleOk: $tailscaleOk,
        tailscaleIp: $tailscaleIp,
        wgOk: $wgOk,
        wgIp: $wgIp,
        sipgnReachable: $sipgnReachable,
        rttMs: $rttMs,
        onvifAgentOk: $onvifAgentOk,
        nvrReachable: $nvrReachable,
        diskUsedPct: $diskUsedPct,
        uptimeSec: $uptimeSec,
        kernel: $kernel,
        timestamp: $timestamp
      }
      + (if optNum($camCount) != null then { cameraActiveCount: optNum($camCount) } else {} end)
      + (if optNum($retDays) != null then { nvrRetentionDays: optNum($retDays) } else {} end)
      + (if optNum($spDown) != null then { speedDownMbps: optNum($spDown) } else {} end)
      + (if optNum($spUp) != null then { speedUpMbps: optNum($spUp) } else {} end)
      + (if optNum($ramUsedPct) != null then { ramUsedPct: optNum($ramUsedPct) } else {} end)
      + (if optNum($cpuLoad1m) != null then { cpuLoad1m: optNum($cpuLoad1m) } else {} end)
      + (if optNum($cpuTempC) != null then { cpuTempC: optNum($cpuTempC) } else {} end)
      + (if $ntpSynced == "true" then { ntpSynced: true } elif $ntpSynced == "false" then { ntpSynced: false } else {} end)
      + (if optNum($nvrRttMs) != null then { nvrRttMs: optNum($nvrRttMs) } else {} end)
      + (if ($cameras | length) > 0 then { cameras: $cameras } else {} end)
    )
  }')

# 7. Kirim heartbeat ke Dashboard MSP / Yayasan dan cek instruksi on-demand speedtest
TEL_RESP=$(curl -fsS -m 10 -X POST \
  -H "Content-Type: application/json" \
  -H "X-SPPG-Token: ${API_TOKEN}" \
  -d "$PAYLOAD" \
  "${API_URL}" 2>/dev/null || true)

# 7b. On-demand speedtest (hanya jalan bila admin/teknisi klik "Uji Speedtest" di portal)
if [[ -n "$TEL_RESP" ]] && echo "$TEL_RESP" | jq -e '.runSpeedtest == true' >/dev/null 2>&1; then
  if ! command -v speedtest-cli >/dev/null 2>&1; then
    DEBIAN_FRONTEND=noninteractive apt-get update -y -qq >/dev/null 2>&1 || true
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq speedtest-cli >/dev/null 2>&1 || true
  fi
  if command -v speedtest-cli >/dev/null 2>&1; then
    ST_JSON=$(speedtest-cli --json --timeout 20 2>/dev/null || true)
    if [[ -n "$ST_JSON" ]]; then
      NEW_DOWN=$(echo "$ST_JSON" | jq -r '((.download // 0) / 1000000 * 10 | round) / 10')
      NEW_UP=$(echo "$ST_JSON" | jq -r '((.upload // 0) / 1000000 * 10 | round) / 10')
      if [[ -n "$NEW_DOWN" && -n "$NEW_UP" ]]; then
        cat >"$METRICS_FILE" <<EOF
CAMERA_ACTIVE_COUNT="${CAMERA_ACTIVE_COUNT}"
NVR_RETENTION_DAYS="${NVR_RETENTION_DAYS}"
SPEED_DOWN_MBPS="${NEW_DOWN}"
SPEED_UP_MBPS="${NEW_UP}"
EOF
        chmod 600 "$METRICS_FILE"
        ST_PAYLOAD=$(echo "$PAYLOAD" | jq \
          --argjson d "$NEW_DOWN" \
          --argjson u "$NEW_UP" \
          '.telemetry.speedDownMbps = $d | .telemetry.speedUpMbps = $u | .telemetry.speedtestRun = true')
        curl -fsS -m 10 -X POST \
          -H "Content-Type: application/json" \
          -H "X-SPPG-Token: ${API_TOKEN}" \
          -d "$ST_PAYLOAD" \
          "${API_URL}" >/dev/null 2>&1 || true
      fi
    fi
  fi
fi

# 8. Auto-update agen aman (cek SHA-256 + bash -n, maks. 1x per 60 menit)
if [[ "${AUTO_UPDATE_AGENT:-true}" == "true" ]]; then
  SELF_PATH="/usr/local/bin/sppg-telemetry-agent.sh"
  STAMP_FILE="/var/lib/sppg-telemetry.last-update-check"
  NOW_EPOCH=$(date +%s)
  LAST_EPOCH=0
  [[ -f "$STAMP_FILE" ]] && LAST_EPOCH=$(cat "$STAMP_FILE" 2>/dev/null || echo 0)

  if [[ "${FORCE_UPDATE:-0}" == "1" ]] || (( NOW_EPOCH - LAST_EPOCH >= 3600 )); then
    mkdir -p /var/lib 2>/dev/null || true
    echo "$NOW_EPOCH" > "$STAMP_FILE" 2>/dev/null || true
    if [[ -w "$SELF_PATH" ]] && command -v sha256sum >/dev/null 2>&1; then
      REMOTE_SHA=$(curl -fsS -m 5 "${BASE_URL}/api/provisioning/agent?format=meta" 2>/dev/null | jq -r '.sha256 // empty' || true)
      LOCAL_SHA=$(sha256sum "$SELF_PATH" | awk '{print $1}')
      if [[ -n "$REMOTE_SHA" && "$REMOTE_SHA" != "$LOCAL_SHA" ]]; then
        TMP_AGENT="${SELF_PATH}.new"
        if curl -fsSL -m 15 "${BASE_URL}/api/provisioning/agent" -o "$TMP_AGENT" 2>/dev/null; then
          NEW_SHA=$(sha256sum "$TMP_AGENT" | awk '{print $1}')
          if [[ "$NEW_SHA" == "$REMOTE_SHA" ]] && head -n 1 "$TMP_AGENT" | grep -q '^#!/usr/bin/env bash' && bash -n "$TMP_AGENT" 2>/dev/null; then
            chmod 755 "$TMP_AGENT"
            mv "$TMP_AGENT" "$SELF_PATH"
          else
            rm -f "$TMP_AGENT"
          fi
        else
          rm -f "$TMP_AGENT"
        fi
      fi
    fi
  fi
fi
