import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser, canResolveAlerts } from "@/lib/rbac";
import { AppShell } from "@/components/AppShell";
import { AlertsView, type AlertItem } from "@/components/AlertsView";

export default async function AlertsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const sppgWhere = buildSppgWhereForUser(user);
  const rows = await prisma.fleetAlert.findMany({
    where: { sppg: sppgWhere },
    include: {
      sppg: {
        select: {
          id: true,
          code: true,
          name: true,
          cluster: true,
          tenant: { select: { name: true } },
        },
      },
    },
    orderBy: [{ isResolved: "asc" }, { createdAt: "desc" }],
    take: 100,
  });

  const openAlertsCount = rows.filter((r) => !r.isResolved).length;

  const initialAlerts: AlertItem[] = rows.map((r) => ({
    id: r.id,
    severity: r.severity,
    category: r.category,
    message: r.message,
    isResolved: r.isResolved,
    createdAt: r.createdAt.toISOString(),
    resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
    sppg: {
      id: r.sppg.id,
      code: r.sppg.code,
      name: r.sppg.name,
      cluster: r.sppg.cluster,
      tenantName: r.sppg.tenant.name,
    },
  }));

  return (
    <AppShell user={user} openAlertsCount={openAlertsCount}>
      <AlertsView
        initialAlerts={initialAlerts}
        canResolve={canResolveAlerts(user.role)}
      />
    </AppShell>
  );
}
