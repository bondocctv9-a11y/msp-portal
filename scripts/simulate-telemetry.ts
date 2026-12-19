/**
 * Simulator payload sppg-telemetry-agent.sh untuk pengujian E2E lokal.
 * Pemakaian:
 *   pnpm simulate:telemetry [online|degraded|offline] [SPPG_CODE] [TOKEN]
 */
const API_URL = process.env.TELEMETRY_API_URL ?? "http://localhost:3001/api/telemetry";
const mode = (process.argv[2] ?? "online").toLowerCase();
const sppgId = process.argv[3] ?? "SPPG-JKT-001";
const token = process.argv[4] ?? "token-sppg-jkt-001";

const scenarios: Record<string, Record<string, unknown>> = {
  online: {
    tailscaleOk: true,
    tailscaleIp: "10.128.14.21",
    sipgnReachable: true,
    rttMs: 17.8,
    onvifAgentOk: true,
    nvrReachable: true,
    diskUsedPct: 29,
    uptimeSec: 612000,
    kernel: "6.8.0-45-generic",
    cameraActiveCount: 10,
    nvrRetentionDays: 34,
    speedDownMbps: 64.2,
    speedUpMbps: 59.8,
  },
  degraded: {
    tailscaleOk: true,
    tailscaleIp: "10.128.14.21",
    sipgnReachable: true,
    rttMs: 85.4,
    onvifAgentOk: false,
    nvrReachable: true,
    diskUsedPct: 88,
    uptimeSec: 612000,
    kernel: "6.8.0-45-generic",
    cameraActiveCount: 8,
    nvrRetentionDays: 25,
    speedDownMbps: 42.0,
    speedUpMbps: 38.5,
  },
  offline: {
    tailscaleOk: false,
    tailscaleIp: "",
    sipgnReachable: false,
    rttMs: 0,
    onvifAgentOk: false,
    nvrReachable: false,
    diskUsedPct: 62,
    uptimeSec: 1200,
    kernel: "6.8.0-45-generic",
    cameraActiveCount: 0,
    nvrRetentionDays: 30,
    speedDownMbps: 0,
    speedUpMbps: 0,
  },
};

async function main() {
  const telemetry = scenarios[mode];
  if (!telemetry) {
    console.error("Mode tidak dikenal. Gunakan: online | degraded | offline");
    process.exit(1);
  }

  const payload = {
    sppgId,
    sppgName: sppgId,
    yayasan: "Simulator Lokal",
    zeroVideoAccess: true,
    telemetry: {
      ...telemetry,
      timestamp: new Date().toISOString(),
    },
  };

  console.log(`Mengirim simulasi [${mode}] untuk ${sppgId} ke ${API_URL}...`);
  const res = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-SPPG-Token": token,
    },
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  console.log(`HTTP ${res.status}: ${text}`);
  if (!res.ok) process.exit(1);
}

main().catch((err) => {
  console.error("Gagal menghubungi endpoint telemetry:", err.message);
  process.exit(1);
});
