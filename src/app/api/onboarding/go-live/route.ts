import { NextRequest, NextResponse } from "next/server";
import { TenantStatus } from "@prisma/client";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser, canAccessPools } from "@/lib/rbac";

/**
 * Menandai SPPG resmi Go-Live sekaligus mempromosikan Tenant dari DRAFT -> ACTIVE secara atomik.
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAccessPools(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const sppgId = String(body?.sppgId ?? "").trim();
  const tenantId = String(body?.tenantId ?? "").trim();

  if (!sppgId && !tenantId) {
    return NextResponse.json({ error: "sppgId atau tenantId wajib diisi." }, { status: 400 });
  }

  const now = new Date();

  if (sppgId) {
    const sppg = await prisma.sppg.findFirst({
      where: { AND: [{ id: sppgId }, buildSppgWhereForUser(user)] },
      include: { tenant: { select: { id: true, code: true, status: true } } },
    });

    if (!sppg) {
      return NextResponse.json(
        { error: "SPPG tidak ditemukan atau di luar akses Anda." },
        { status: 404 }
      );
    }

    const goLiveAt = sppg.goLiveAt ?? now;
    const [updated] = await prisma.$transaction([
      prisma.sppg.update({
        where: { id: sppg.id },
        data: { goLiveAt },
        select: { id: true, code: true, name: true, goLiveAt: true, tenantId: true },
      }),
      ...(sppg.tenant.status === TenantStatus.DRAFT
        ? [
            prisma.tenant.update({
              where: { id: sppg.tenant.id },
              data: { status: TenantStatus.ACTIVE, onboardingStep: 5 },
            }),
          ]
        : []),
    ]);

    if (!sppg.goLiveAt || sppg.tenant.status === TenantStatus.DRAFT) {
      await recordAuditLog({
        userId: user.id,
        action: "SPPG_GO_LIVE",
        targetType: "Sppg",
        targetId: sppg.id,
        metadata: {
          code: sppg.code,
          tenantCode: sppg.tenant.code,
          tenantPromoted: sppg.tenant.status === TenantStatus.DRAFT,
          goLiveAt: goLiveAt.toISOString(),
        },
      });
    }

    return NextResponse.json({
      ok: true,
      tenantStatus: TenantStatus.ACTIVE,
      sppg: {
        ...updated,
        goLiveAt: updated.goLiveAt ? updated.goLiveAt.toISOString() : null,
      },
    });
  }

  // Fallback: promosi Tenant langsung (khusus superadmin)
  if (user.role !== "superadmin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const tenant = await prisma.tenant.update({
    where: { id: tenantId },
    data: { status: TenantStatus.ACTIVE, onboardingStep: 5 },
    select: { id: true, code: true, status: true },
  });

  await recordAuditLog({
    userId: user.id,
    action: "TENANT_GO_LIVE",
    targetType: "Tenant",
    targetId: tenant.id,
    metadata: { code: tenant.code },
  });

  return NextResponse.json({ ok: true, tenantStatus: tenant.status });
}
