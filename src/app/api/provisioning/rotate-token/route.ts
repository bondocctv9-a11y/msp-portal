import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateRandomToken, hashToken } from "@/lib/crypto";
import { buildSppgWhereForUser, canAccessPools } from "@/lib/rbac";

/**
 * Generate / rotasi token telemetri untuk halaman /provisioning.
 * Dapat diakses superadmin (semua SPPG) dan teknisi (SPPG di klasternya).
 */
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
    include: { tenant: { select: { name: true } } },
  });

  if (!sppg) {
    return NextResponse.json(
      { error: "SPPG tidak ditemukan atau di luar klaster Anda." },
      { status: 404 }
    );
  }

  const rawToken = generateRandomToken("sppg");
  await prisma.sppg.update({
    where: { id: sppg.id },
    data: { apiTokenHash: hashToken(rawToken) },
  });

  await recordAuditLog({
    userId: user.id,
    action: "SPPG_TOKEN_ROTATED",
    targetType: "Sppg",
    targetId: sppg.id,
    metadata: { code: sppg.code, via: "provisioning" },
  });

  return NextResponse.json({
    sppg: {
      id: sppg.id,
      code: sppg.code,
      name: sppg.name,
      tenantName: sppg.tenant.name,
      nvrLocalIp: sppg.nvrLocalIp,
    },
    rawToken,
  });
}
