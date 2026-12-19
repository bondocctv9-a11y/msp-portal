import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser } from "@/lib/rbac";
import { getEffectiveHealthStatus } from "@/lib/telemetry";

function csvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const where = buildSppgWhereForUser(user);
  const rows = await prisma.sppg.findMany({
    where,
    include: {
      tenant: { select: { code: true, name: true } },
    },
    orderBy: [{ cluster: "asc" }, { code: "asc" }],
  });

  const headers = [
    "Kode SPPG",
    "Nama SPPG",
    "Klaster",
    "Tenant/Yayasan",
    "Status",
    "Last Seen",
    "Tailscale OK",
    "Tailscale IP",
    "SIPGN OK",
    "RTT (ms)",
    "ONVIF Agent OK",
    "NVR RTSP OK",
    "Kamera Aktif",
    "Target Kamera",
    "Retensi NVR (hari)",
    "Disk Mini PC (%)",
    "Speed Down (Mbps)",
    "Speed Up (Mbps)",
  ];

  const lines = [headers.map(csvCell).join(",")];

  for (const r of rows) {
    const status = getEffectiveHealthStatus(r.healthStatus, r.lastSeenAt);
    lines.push(
      [
        r.code,
        r.name,
        r.cluster,
        r.tenant.name,
        status,
        r.lastSeenAt ? r.lastSeenAt.toISOString() : "",
        r.tailscaleOk ? "YA" : "TIDAK",
        r.tailscaleIp ?? "",
        r.sipgnReachable ? "YA" : "TIDAK",
        r.rttMs ?? "",
        r.onvifAgentOk ? "YA" : "TIDAK",
        r.nvrReachable ? "YA" : "TIDAK",
        r.cameraActiveCount ?? "",
        r.targetCameraCount,
        r.nvrRetentionDays ?? "",
        r.diskUsedPct ?? "",
        r.speedDownMbps ?? "",
        r.speedUpMbps ?? "",
      ]
        .map(csvCell)
        .join(",")
    );
  }

  const dateStamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="laporan-armada-sppg-${dateStamp}.csv"`,
    },
  });
}
