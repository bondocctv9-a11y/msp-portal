import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser } from "@/lib/rbac";
import { getEffectiveHealthStatus } from "@/lib/telemetry";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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

  const fleet = rows.map(({ apiTokenHash: _hidden, ...item }) => ({
    ...item,
    effectiveStatus: getEffectiveHealthStatus(item.healthStatus, item.lastSeenAt),
  }));

  return NextResponse.json({ fleet });
}
