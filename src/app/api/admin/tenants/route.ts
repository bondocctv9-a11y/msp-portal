import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canManageMasterData } from "@/lib/rbac";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageMasterData(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const tenants = await prisma.tenant.findMany({
    include: { _count: { select: { sppgs: true, users: true } } },
    orderBy: { code: "asc" },
  });

  return NextResponse.json({ tenants });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageMasterData(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const code = String(body?.code ?? "").trim().toUpperCase();
  const name = String(body?.name ?? "").trim();
  const picName = body?.picName ? String(body.picName).trim() : null;
  const picPhone = body?.picPhone ? String(body.picPhone).trim() : null;

  if (!code || !name) {
    return NextResponse.json(
      { error: "Kode dan Nama Yayasan/Mitra wajib diisi." },
      { status: 400 }
    );
  }

  const exists = await prisma.tenant.findUnique({ where: { code } });
  if (exists) {
    return NextResponse.json(
      { error: `Kode Tenant ${code} sudah digunakan.` },
      { status: 409 }
    );
  }

  const tenant = await prisma.tenant.create({
    data: { code, name, picName, picPhone },
    include: { _count: { select: { sppgs: true, users: true } } },
  });

  await recordAuditLog({
    userId: user.id,
    action: "TENANT_CREATED",
    targetType: "Tenant",
    targetId: tenant.id,
    metadata: { code, name },
  });

  return NextResponse.json({ tenant }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageMasterData(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const tenantId = String(body?.tenantId ?? "").trim();
  const name = String(body?.name ?? "").trim();
  const picName = body?.picName !== undefined ? (String(body.picName).trim() || null) : undefined;
  const picPhone = body?.picPhone !== undefined ? (String(body.picPhone).trim() || null) : undefined;

  if (!tenantId || !name) {
    return NextResponse.json(
      { error: "tenantId dan Nama Yayasan/Mitra wajib diisi." },
      { status: 400 }
    );
  }

  const tenant = await prisma.tenant.update({
    where: { id: tenantId },
    data: {
      name,
      ...(picName !== undefined ? { picName } : {}),
      ...(picPhone !== undefined ? { picPhone } : {}),
    },
    include: { _count: { select: { sppgs: true, users: true } } },
  });

  await recordAuditLog({
    userId: user.id,
    action: "TENANT_UPDATED",
    targetType: "Tenant",
    targetId: tenant.id,
    metadata: { code: tenant.code, name: tenant.name },
  });

  return NextResponse.json({ tenant });
}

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

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: { _count: { select: { sppgs: true, users: true } } },
  });

  if (!tenant) {
    return NextResponse.json({ error: "Tenant tidak ditemukan." }, { status: 404 });
  }

  if (tenant._count.sppgs > 0 || tenant._count.users > 0) {
    return NextResponse.json(
      {
        error: `Tenant ${tenant.code} tidak dapat dihapus karena masih memiliki ${tenant._count.sppgs} SPPG dan ${tenant._count.users} user.`,
      },
      { status: 409 }
    );
  }

  await prisma.tenant.delete({ where: { id: tenantId } });

  await recordAuditLog({
    userId: user.id,
    action: "TENANT_DELETED",
    targetType: "Tenant",
    targetId: tenantId,
    metadata: { code: tenant.code, name: tenant.name },
  });

  return NextResponse.json({ ok: true });
}
