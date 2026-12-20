import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser } from "@/lib/rbac";
import { getEffectiveHealthStatus } from "@/lib/telemetry";
import { AppShell } from "@/components/AppShell";
import { FleetDashboard, type FleetItem } from "@/components/FleetDashboard";

export default async function FleetPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const where = buildSppgWhereForUser(user);
  const rows = await prisma.sppg.findMany({
    where,
    include: {
      tenant: { select: { id: true, code: true, name: true } },
      alerts: {
        where: { isResolved: false },
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: [{ cluster: "asc" }, { code: "asc" }],
  });

  const openAlertsCount = rows.reduce((sum, r) => sum + r.alerts.length, 0);

  const initialFleet: FleetItem[] = rows.map(({ apiTokenHash: _hidden, ...item }) => ({
    id: item.id,
    code: item.code,
    name: item.name,
    cluster: item.cluster,
    address: item.address,
    nvrLocalIp: item.nvrLocalIp,
    targetCameraCount: item.targetCameraCount,
    effectiveStatus: getEffectiveHealthStatus(item.healthStatus, item.lastSeenAt),
    lastSeenAt: item.lastSeenAt ? item.lastSeenAt.toISOString() : null,
    goLiveAt: item.goLiveAt ? item.goLiveAt.toISOString() : null,
    tailscaleOk: item.tailscaleOk,
    tailscaleIp: item.tailscaleIp,
    sipgnReachable: item.sipgnReachable,
    rttMs: item.rttMs,
    onvifAgentOk: item.onvifAgentOk,
    nvrReachable: item.nvrReachable,
    diskUsedPct: item.diskUsedPct,
    uptimeSec: item.uptimeSec,
    kernelVersion: item.kernelVersion,
    cameraActiveCount: item.cameraActiveCount,
    nvrRetentionDays: item.nvrRetentionDays,
    speedDownMbps: item.speedDownMbps,
    speedUpMbps: item.speedUpMbps,
    tenant: item.tenant,
    alerts: item.alerts.map((a) => ({
      id: a.id,
      severity: a.severity,
      category: a.category,
      message: a.message,
      createdAt: a.createdAt.toISOString(),
    })),
  }));

  return (
    <AppShell user={user} openAlertsCount={openAlertsCount}>
      <FleetDashboard initialFleet={initialFleet} />
    </AppShell>
  );
}
