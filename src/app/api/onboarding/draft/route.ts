import { NextRequest, NextResponse } from "next/server";
import { LegalEntityType, TenantStatus } from "@prisma/client";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canManageMasterData } from "@/lib/rbac";

const VALID_LEGAL = new Set<LegalEntityType>([
  "YAYASAN",
  "PT",
  "CV",
  "KOPERASI",
  "PERORANGAN",
]);
const VALID_STATUS = new Set<TenantStatus>([
  "DRAFT",
  "ACTIVE",
  "SUSPEND",
  "TERMINATE",
]);

function parseOptionalDate(val: unknown): Date | null | undefined {
  if (val === undefined) return undefined;
  if (val === null || String(val).trim() === "") return null;
  const d = new Date(String(val));
  return Number.isNaN(d.getTime()) ? null : d;
}

function cleanOpt(val: unknown): string | null | undefined {
  if (val === undefined) return undefined;
  const s = String(val ?? "").trim();
  return s.length > 0 ? s : null;
}

/**
 * Buat draft Tenant / Yayasan baru dengan kode otomatis TNT-YYYY-XXX.
 */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageMasterData(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const year = new Date().getFullYear();
  const count = await prisma.tenant.count();
  let seq = count + 1;
  let code = `TNT-${year}-${String(seq).padStart(3, "0")}`;

  while (await prisma.tenant.findUnique({ where: { code }, select: { id: true } })) {
    seq += 1;
    code = `TNT-${year}-${String(seq).padStart(3, "0")}`;
  }

  const tenant = await prisma.tenant.create({
    data: {
      code,
      name: `Draft Yayasan ${code}`,
      status: TenantStatus.DRAFT,
      onboardingStep: 1,
      legalType: LegalEntityType.YAYASAN,
    },
  });

  await recordAuditLog({
    userId: user.id,
    action: "ONBOARDING_DRAFT_CREATED",
    targetType: "Tenant",
    targetId: tenant.id,
    metadata: { code: tenant.code },
  });

  return NextResponse.json({ tenant }, { status: 201 });
}

/**
 * Auto-save draft saat pindah tab atau update data Tenant / status lifecycle.
 */
export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageMasterData(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const tenantId = String(body?.tenantId ?? "").trim();
  if (!tenantId) {
    return NextResponse.json({ error: "tenantId wajib diisi." }, { status: 400 });
  }

  const existing = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!existing) {
    return NextResponse.json({ error: "Tenant tidak ditemukan." }, { status: 404 });
  }

  const data: Record<string, unknown> = {};

  // Kode hanya boleh diubah selama masih DRAFT
  if (body?.code !== undefined && existing.status === TenantStatus.DRAFT) {
    const newCode = String(body.code).trim().toUpperCase();
    if (newCode && newCode !== existing.code) {
      const conflict = await prisma.tenant.findUnique({
        where: { code: newCode },
        select: { id: true },
      });
      if (conflict) {
        return NextResponse.json(
          { error: `Kode Tenant ${newCode} sudah digunakan.` },
          { status: 409 }
        );
      }
      data.code = newCode;
    }
  }

  if (body?.name !== undefined) {
    const name = String(body.name).trim();
    if (name.length > 0) data.name = name;
  }

  if (body?.onboardingStep !== undefined) {
    const step = Number(body.onboardingStep);
    if (Number.isInteger(step) && step >= 1 && step <= 5) {
      data.onboardingStep = step;
    }
  }

  if (body?.legalType !== undefined) {
    const lt = String(body.legalType).trim().toUpperCase() as LegalEntityType;
    if (VALID_LEGAL.has(lt)) data.legalType = lt;
  }

  if (body?.status !== undefined) {
    const st = String(body.status).trim().toUpperCase() as TenantStatus;
    if (VALID_STATUS.has(st)) data.status = st;
  }

  for (const key of [
    "npwp",
    "aktaOrNib",
    "address",
    "city",
    "province",
    "mapLocation",
    "picName",
    "picPosition",
    "picPhone",
    "picEmail",
    "notes",
  ] as const) {
    const v = cleanOpt(body?.[key]);
    if (v !== undefined) data[key] = v;
  }

  const cs = parseOptionalDate(body?.contractStart);
  if (cs !== undefined) data.contractStart = cs;
  const ce = parseOptionalDate(body?.contractEnd);
  if (ce !== undefined) data.contractEnd = ce;

  const updated = await prisma.tenant.update({
    where: { id: tenantId },
    data,
  });

  if (data.status && data.status !== existing.status) {
    await recordAuditLog({
      userId: user.id,
      action: "TENANT_STATUS_CHANGED",
      targetType: "Tenant",
      targetId: updated.id,
      metadata: { code: updated.code, from: existing.status, to: data.status },
    });
  }

  return NextResponse.json({
    ok: true,
    savedAt: new Date().toISOString(),
    tenant: {
      ...updated,
      contractStart: updated.contractStart ? updated.contractStart.toISOString().slice(0, 10) : "",
      contractEnd: updated.contractEnd ? updated.contractEnd.toISOString().slice(0, 10) : "",
    },
  });
}

/**
 * Hapus draft onboarding (hanya status DRAFT tanpa SPPG/User terkait).
 */
export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageMasterData(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const tenantId = req.nextUrl.searchParams.get("tenantId")?.trim();
  if (!tenantId) {
    return NextResponse.json({ error: "tenantId wajib diisi." }, { status: 400 });
  }

  const existing = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: { _count: { select: { sppgs: true, users: true } } },
  });

  if (!existing) {
    return NextResponse.json({ error: "Draft tidak ditemukan." }, { status: 404 });
  }
  if (existing.status !== TenantStatus.DRAFT) {
    return NextResponse.json(
      { error: "Hanya tenant berstatus DRAFT yang dapat dihapus dari halaman onboarding." },
      { status: 409 }
    );
  }
  if (existing._count.sppgs > 0 || existing._count.users > 0) {
    return NextResponse.json(
      {
        error: `Draft masih memiliki ${existing._count.sppgs} SPPG dan ${existing._count.users} akun user.`,
      },
      { status: 409 }
    );
  }

  await prisma.tenant.delete({ where: { id: tenantId } });
  await recordAuditLog({
    userId: user.id,
    action: "ONBOARDING_DRAFT_DELETED",
    targetType: "Tenant",
    targetId: tenantId,
    metadata: { code: existing.code },
  });

  return NextResponse.json({ ok: true });
}
