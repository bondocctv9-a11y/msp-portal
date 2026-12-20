import { AlertCategory, AlertSeverity, HealthStatus } from "@prisma/client";
import { prisma } from "./prisma";
import { sendAlertNotification } from "./notify";

export interface TelemetryInput {
  tailscaleOk: boolean;
  tailscaleIp?: string | null;
  sipgnReachable: boolean;
  rttMs?: number | null;
  onvifAgentOk: boolean;
  nvrReachable: boolean;
  diskUsedPct?: number | null;
  uptimeSec?: number | null;
  cameraActiveCount?: number | null;
  nvrRetentionDays?: number | null;
  speedDownMbps?: number | null;
  speedUpMbps?: number | null;
  targetCameraCount?: number;
  offlineCameras?: Array<{ code: string; areaName?: string }>;
}

interface DetectedIssue {
  category: AlertCategory;
  severity: AlertSeverity;
  message: string;
}

export function evaluateTelemetry(input: TelemetryInput): {
  healthStatus: HealthStatus;
  issues: DetectedIssue[];
} {
  const issues: DetectedIssue[] = [];
  const minCam = input.targetCameraCount ?? 10;

  if (!input.tailscaleOk) {
    issues.push({
      category: AlertCategory.TAILSCALE_DOWN,
      severity: AlertSeverity.CRITICAL,
      message: "Interface Tailscale (tailscale0) tidak aktif.",
    });
  }

  if (!input.sipgnReachable) {
    issues.push({
      category: AlertCategory.SIPGN_UNREACHABLE,
      severity: AlertSeverity.CRITICAL,
      message: "Server BGN (argus-core-sipgn.bgn.go.id) tidak dapat dijangkau.",
    });
  }

  if (!input.onvifAgentOk) {
    issues.push({
      category: AlertCategory.ONVIF_DOWN,
      severity: AlertSeverity.CRITICAL,
      message: "Service onvif-agent tidak aktif di Mini PC.",
    });
  }

  if (!input.nvrReachable) {
    issues.push({
      category: AlertCategory.NVR_UNREACHABLE,
      severity: AlertSeverity.CRITICAL,
      message: "Port RTSP (554) NVR/DVR lokal tidak merespons.",
    });
  }

  const offlineCams = input.offlineCameras ?? [];
  if (
    offlineCams.length > 0 ||
    (typeof input.cameraActiveCount === "number" && input.cameraActiveCount < minCam)
  ) {
    const camLabels = offlineCams
      .map((c) => (c.areaName ? `${c.code} (${c.areaName})` : c.code))
      .join(", ");
    const countPart =
      typeof input.cameraActiveCount === "number"
        ? `Aktif ${input.cameraActiveCount}/${minCam} unit.`
        : "";
    const message =
      offlineCams.length > 0
        ? `Kamera offline: ${camLabels}. ${countPart}`.trim()
        : `Kamera aktif ${input.cameraActiveCount}/${minCam} unit (di bawah standar area kritis).`;

    issues.push({
      category: AlertCategory.CAMERA_BELOW_MIN,
      severity: AlertSeverity.WARNING,
      message,
    });
  }

  if (typeof input.nvrRetentionDays === "number" && input.nvrRetentionDays < 30) {
    issues.push({
      category: AlertCategory.RETENTION_BELOW_30D,
      severity: AlertSeverity.WARNING,
      message: `Retensi rekaman NVR ${input.nvrRetentionDays} hari (wajib minimal 30 hari).`,
    });
  }

  if (
    (typeof input.speedDownMbps === "number" && input.speedDownMbps < 50) ||
    (typeof input.speedUpMbps === "number" && input.speedUpMbps < 50)
  ) {
    issues.push({
      category: AlertCategory.INTERNET_BELOW_MIN,
      severity: AlertSeverity.WARNING,
      message: `Kecepatan internet (${input.speedDownMbps ?? 0}/${input.speedUpMbps ?? 0} Mbps) di bawah standar 50 Mbps 1:1.`,
    });
  }

  if (typeof input.diskUsedPct === "number" && input.diskUsedPct >= 85) {
    issues.push({
      category: AlertCategory.DISK_HIGH,
      severity: AlertSeverity.WARNING,
      message: `Penggunaan disk Mini PC tinggi (${input.diskUsedPct}%).`,
    });
  }

  let healthStatus: HealthStatus = HealthStatus.ONLINE;
  if (!input.tailscaleOk && !input.sipgnReachable) {
    healthStatus = HealthStatus.OFFLINE;
  } else if (issues.length > 0) {
    healthStatus = HealthStatus.DEGRADED;
  }

  return { healthStatus, issues };
}

export async function syncFleetAlerts(sppgId: string, issues: DetectedIssue[]) {
  const activeCategories = new Set(issues.map((i) => i.category));

  // Auto-resolve alert yang sudah pulih (termasuk HEARTBEAT_LOST karena baru saja melapor)
  const existingOpen = await prisma.fleetAlert.findMany({
    where: { sppgId, isResolved: false },
  });

  const toResolveIds = existingOpen
    .filter((a) => a.category === AlertCategory.HEARTBEAT_LOST || !activeCategories.has(a.category))
    .map((a) => a.id);

  if (toResolveIds.length > 0) {
    await prisma.fleetAlert.updateMany({
      where: { id: { in: toResolveIds } },
      data: { isResolved: true, resolvedAt: new Date() },
    });
  }

  // Buat alert baru untuk kategori yang belum terbuka, dan perbarui pesan alert yg masih aktif jika berubah
  const issueByCategory = new Map(issues.map((i) => [i.category, i]));
  for (const existing of existingOpen) {
    if (toResolveIds.includes(existing.id)) continue;
    const latest = issueByCategory.get(existing.category);
    if (latest && latest.message !== existing.message) {
      await prisma.fleetAlert.update({
        where: { id: existing.id },
        data: { message: latest.message, severity: latest.severity },
      });
    }
  }

  const stillOpenCategories = new Set(
    existingOpen.filter((a) => !toResolveIds.includes(a.id)).map((a) => a.category)
  );

  const toCreate = issues.filter((i) => !stillOpenCategories.has(i.category));
  if (toCreate.length > 0) {
    await prisma.fleetAlert.createMany({
      data: toCreate.map((issue) => ({
        sppgId,
        severity: issue.severity,
        category: issue.category,
        message: issue.message,
      })),
    });

    const sppg = await prisma.sppg.findUnique({
      where: { id: sppgId },
      select: { code: true, name: true },
    });
    for (const issue of toCreate.filter((i) => i.severity === AlertSeverity.CRITICAL)) {
      await sendAlertNotification({
        title: `Alert ${issue.category}`,
        message: issue.message,
        severity: "CRITICAL",
        sppgCode: sppg ? `${sppg.code} (${sppg.name})` : sppgId,
      });
    }
  }
}

export function getEffectiveHealthStatus(
  storedStatus: HealthStatus,
  lastSeenAt: Date | null
): HealthStatus {
  if (!lastSeenAt) return HealthStatus.PENDING;

  const staleMin = Number(process.env.HEARTBEAT_STALE_MINUTES ?? 5);
  const offlineMin = Number(process.env.HEARTBEAT_OFFLINE_MINUTES ?? 15);
  const diffMin = (Date.now() - lastSeenAt.getTime()) / 60000;

  if (diffMin >= offlineMin) return HealthStatus.OFFLINE;
  if (diffMin >= staleMin && storedStatus === HealthStatus.ONLINE) {
    return HealthStatus.DEGRADED;
  }
  return storedStatus;
}
