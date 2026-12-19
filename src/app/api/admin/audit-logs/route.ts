import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canManageMasterData } from "@/lib/rbac";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageMasterData(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const action = req.nextUrl.searchParams.get("action")?.trim() || undefined;
  const limitParam = Number(req.nextUrl.searchParams.get("limit") ?? 50);
  const take = Number.isFinite(limitParam)
    ? Math.min(200, Math.max(10, Math.floor(limitParam)))
    : 50;

  const audits = await prisma.auditLog.findMany({
    where: action ? { action } : undefined,
    include: { user: { select: { email: true } } },
    orderBy: { createdAt: "desc" },
    take,
  });

  return NextResponse.json({
    audits: audits.map((a) => ({
      id: a.id,
      action: a.action,
      targetType: a.targetType,
      targetId: a.targetId,
      metadata: a.metadata,
      userEmail: a.user?.email ?? null,
      createdAt: a.createdAt.toISOString(),
    })),
  });
}
