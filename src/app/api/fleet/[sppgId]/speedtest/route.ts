import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser, canAccessPools } from "@/lib/rbac";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ sppgId: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAccessPools(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { sppgId } = await params;
  const sppg = await prisma.sppg.findFirst({
    where: { AND: [{ id: sppgId }, buildSppgWhereForUser(user)] },
    select: { id: true, code: true, name: true },
  });

  if (!sppg) {
    return NextResponse.json(
      { error: "SPPG tidak ditemukan atau di luar akses Anda." },
      { status: 404 }
    );
  }

  const now = new Date();
  await prisma.sppg.update({
    where: { id: sppg.id },
    data: { speedtestRequestedAt: now },
  });

  await recordAuditLog({
    userId: user.id,
    action: "SPEEDTEST_REQUESTED",
    targetType: "Sppg",
    targetId: sppg.id,
    metadata: { code: sppg.code },
  });

  return NextResponse.json({
    ok: true,
    requestedAt: now.toISOString(),
    message: `Permintaan speedtest dikirim ke ${sppg.code}. Mini PC akan menjalankannya pada heartbeat berikutnya (±1 menit).`,
  });
}
