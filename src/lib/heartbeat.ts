import { AlertCategory, AlertSeverity, HealthStatus } from "@prisma/client";
import { prisma } from "./prisma";
import { sendAlertNotification } from "./notify";

export async function evaluateStaleHeartbeats() {
  const staleMin = Number(process.env.HEARTBEAT_STALE_MINUTES ?? 5);
  const offlineMin = Number(process.env.HEARTBEAT_OFFLINE_MINUTES ?? 15);
  const now = Date.now();
  const staleCutoff = new Date(now - staleMin * 60_000);
  const offlineCutoff = new Date(now - offlineMin * 60_000);

  const candidates = await prisma.sppg.findMany({
    where: {
      lastSeenAt: { not: null, lt: staleCutoff },
      healthStatus: { in: [HealthStatus.ONLINE, HealthStatus.DEGRADED] },
    },
    select: { id: true, code: true, name: true, lastSeenAt: true, healthStatus: true },
  });

  let markedDegraded = 0;
  let markedOffline = 0;
  let alertsCreated = 0;

  for (const sppg of candidates) {
    if (!sppg.lastSeenAt) continue;

    if (sppg.lastSeenAt < offlineCutoff) {
      await prisma.sppg.update({
        where: { id: sppg.id },
        data: { healthStatus: HealthStatus.OFFLINE },
      });
      markedOffline += 1;

      const existing = await prisma.fleetAlert.findFirst({
        where: {
          sppgId: sppg.id,
          category: AlertCategory.HEARTBEAT_LOST,
          isResolved: false,
        },
      });

      if (!existing) {
        const message = `Mini PC ${sppg.code} tidak mengirim heartbeat selama > ${offlineMin} menit.`;
        await prisma.fleetAlert.create({
          data: {
            sppgId: sppg.id,
            severity: AlertSeverity.CRITICAL,
            category: AlertCategory.HEARTBEAT_LOST,
            message,
          },
        });
        await sendAlertNotification({
          title: "Heartbeat Lost (> 15 Menit)",
          message,
          severity: "CRITICAL",
          sppgCode: `${sppg.code} (${sppg.name})`,
        });
        alertsCreated += 1;
      }
    } else if (sppg.healthStatus === HealthStatus.ONLINE) {
      await prisma.sppg.update({
        where: { id: sppg.id },
        data: { healthStatus: HealthStatus.DEGRADED },
      });
      markedDegraded += 1;
    }
  }

  return {
    checked: candidates.length,
    markedDegraded,
    markedOffline,
    alertsCreated,
    evaluatedAt: new Date().toISOString(),
  };
}
