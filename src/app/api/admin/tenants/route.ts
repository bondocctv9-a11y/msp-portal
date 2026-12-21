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
  const force = req.nextUrl.searchParams.get("force") === "true";
  const confirmCode = req.nextUrl.searchParams.get("confirmCode")?.trim().toUpperCase();

  if (!tenantId) {
    return NextResponse.json({ error: "tenantId wajib diisi." }, { status: 400 });
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: {
      sppgs: { select: { id: true } },
      _count: { select: { sppgs: true, users: true } },
    },
  });

  if (!tenant) {
    return NextResponse.json({ error: "Tenant tidak ditemukan." }, { status: 404 });
  }

  const hasRelations = tenant._count.sppgs > 0 || tenant._count.users > 0;

  if (!force && hasRelations) {
    return NextResponse.json(
      {
        error: `Tenant ${tenant.code} tidak dapat dihapus karena masih memiliki ${tenant._count.sppgs} SPPG dan ${tenant._count.users} user.`,
      },
      { status: 409 }
    );
  }

  if (force) {
    if (tenant.status !== "DRAFT" && tenant.status !== "TERMINATE") {
      return NextResponse.json(
        {
          error: `Hapus permanen (cascade) hanya diizinkan untuk status DRAFT atau TERMINATE (status saat ini: ${tenant.status}).`,
        },
        { status: 409 }
      );
    }

    if (confirmCode !== tenant.code.toUpperCase()) {
      return NextResponse.json(
        {
          error: `Konfirmasi kode tidak cocok. Ketik persis "${tenant.code}" untuk melanjutkan.`,
        },
        { status: 400 }
      );
    }

    const sppgIds = tenant.sppgs.map((s) => s.id);
    const result = await prisma.$transaction(async (tx) => {
      // Kembalikan stok loaner yang masih dipakai tiket milik SPPG tenant ini
      let loansReturned = 0;
      if (sppgIds.length > 0) {
        const activeLoans = await tx.ticketLoan.findMany({
          where: { returnedAt: null, ticket: { sppgId: { in: sppgIds } } },
          select: { id: true, poolItemId: true, qty: true },
        });
        for (const loan of activeLoans) {
          await tx.poolItem.update({
            where: { id: loan.poolItemId },
            data: { availableQty: { increment: loan.qty } },
          });
          loansReturned += loan.qty;
        }
      }

      // Hapus user client (admin_sppg) & sesi mereka; jangan sentuh user MSP
      const deletedUsers = await tx.user.deleteMany({
        where: { tenantId: tenant.id, role: "admin_sppg" },
      });

      // Hapus tenant (SPPG + snapshot/alert/tiket/logbook/areaChecklist ikut cascade)
      await tx.tenant.delete({ where: { id: tenant.id } });

      return {
        sppgDeleted: tenant._count.sppgs,
        usersDeleted: deletedUsers.count,
        loansReturned,
      };
    });

    await recordAuditLog({
      userId: user.id,
      action: "TENANT_FORCE_DELETED",
      targetType: "Tenant",
      targetId: tenantId,
      metadata: {
        code: tenant.code,
        name: tenant.name,
        status: tenant.status,
        ...result,
      },
    });

    return NextResponse.json({ ok: true, deleted: result });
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
