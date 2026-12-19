import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser, canResolveAlerts } from "@/lib/rbac";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sppgWhere = buildSppgWhereForUser(user);
  const alerts = await prisma.fleetAlert.findMany({
    where: {
      sppg: sppgWhere,
    },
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

  return NextResponse.json({ alerts });
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canResolveAlerts(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const alertId = String(body?.alertId ?? "");
  if (!alertId) {
    return NextResponse.json({ error: "alertId wajib diisi." }, { status: 400 });
  }

  const sppgWhere = buildSppgWhereForUser(user);
  const existing = await prisma.fleetAlert.findFirst({
    where: { id: alertId, sppg: sppgWhere },
  });

  if (!existing) {
    return NextResponse.json({ error: "Alert tidak ditemukan." }, { status: 404 });
  }

  const updated = await prisma.fleetAlert.update({
    where: { id: alertId },
    data: { isResolved: true, resolvedAt: new Date() },
  });

  await recordAuditLog({
    userId: user.id,
    action: "ALERT_RESOLVED_MANUAL",
    targetType: "FleetAlert",
    targetId: alertId,
    metadata: { sppgId: existing.sppgId, category: existing.category },
  });

  return NextResponse.json({ alert: updated });
}
