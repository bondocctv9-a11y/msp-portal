import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser, canAccessPools } from "@/lib/rbac";

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAccessPools(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const sppgId = String(body?.sppgId ?? "").trim();
  if (!sppgId) {
    return NextResponse.json({ error: "sppgId wajib diisi." }, { status: 400 });
  }

  const sppg = await prisma.sppg.findFirst({
    where: { AND: [{ id: sppgId }, buildSppgWhereForUser(user)] },
    select: { id: true, code: true, name: true, goLiveAt: true },
  });

  if (!sppg) {
    return NextResponse.json(
      { error: "SPPG tidak ditemukan atau di luar akses Anda." },
      { status: 404 }
    );
  }

  const goLiveAt = sppg.goLiveAt ?? new Date();
  const updated = await prisma.sppg.update({
    where: { id: sppg.id },
    data: { goLiveAt },
    select: { id: true, code: true, name: true, goLiveAt: true },
  });

  if (!sppg.goLiveAt) {
    await recordAuditLog({
      userId: user.id,
      action: "SPPG_GO_LIVE",
      targetType: "Sppg",
      targetId: sppg.id,
      metadata: { code: sppg.code, name: sppg.name, goLiveAt: goLiveAt.toISOString() },
    });
  }

  return NextResponse.json({
    ok: true,
    sppg: {
      ...updated,
      goLiveAt: updated.goLiveAt ? updated.goLiveAt.toISOString() : null,
    },
  });
}
