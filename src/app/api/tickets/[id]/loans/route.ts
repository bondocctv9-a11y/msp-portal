import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildPoolWhereForUser, buildSppgWhereForUser, canAccessPools } from "@/lib/rbac";

/**
 * Dispatch unit loaner dari Spare-Part Pool secara atomik (FOR UPDATE).
 * Hanya untuk superadmin & teknisi (Zero Data Leakage bagi admin_sppg).
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAccessPools(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id: ticketId } = await params;
  const body = await req.json();
  const poolItemId = String(body?.poolItemId ?? "").trim();
  const qty = Math.max(1, Number(body?.qty ?? 1));

  if (!poolItemId || !Number.isInteger(qty)) {
    return NextResponse.json({ error: "poolItemId dan qty valid wajib diisi." }, { status: 400 });
  }

  const ticket = await prisma.ticket.findFirst({
    where: { id: ticketId, sppg: buildSppgWhereForUser(user) },
  });
  if (!ticket) {
    return NextResponse.json({ error: "Tiket tidak ditemukan." }, { status: 404 });
  }

  const allowedPool = await prisma.poolItem.findFirst({
    where: { AND: [{ id: poolItemId }, buildPoolWhereForUser(user)] },
    select: { id: true },
  });
  if (!allowedPool) {
    return NextResponse.json({ error: "Item pool tidak ditemukan di klaster Anda." }, { status: 404 });
  }

  try {
    const loan = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ id: string; availableQty: number }>>`
        SELECT "id", "availableQty" FROM "PoolItem" WHERE "id" = ${poolItemId} FOR UPDATE
      `;
      const row = rows[0];
      if (!row || row.availableQty < qty) {
        throw new Error("STOK_HABIS");
      }

      await tx.poolItem.update({
        where: { id: poolItemId },
        data: { availableQty: row.availableQty - qty },
      });

      return tx.ticketLoan.create({
        data: {
          ticketId,
          poolItemId,
          qty,
          dispatchedById: user.id,
        },
        include: {
          poolItem: { select: { id: true, code: true, name: true, category: true } },
        },
      });
    });

    await recordAuditLog({
      userId: user.id,
      action: "LOANER_DISPATCHED",
      targetType: "TicketLoan",
      targetId: loan.id,
      metadata: { ticketId, poolItemId, qty },
    });

    return NextResponse.json({ loan }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "STOK_HABIS") {
      return NextResponse.json(
        { error: "Stok tersedia di Spare-Part Pool tidak mencukupi." },
        { status: 409 }
      );
    }
    throw err;
  }
}

/**
 * Pengembalian unit loaner ke Spare-Part Pool secara atomik (FOR UPDATE).
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAccessPools(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id: ticketId } = await params;
  const body = await req.json();
  const loanId = String(body?.loanId ?? "").trim();
  if (!loanId) {
    return NextResponse.json({ error: "loanId wajib diisi." }, { status: 400 });
  }

  try {
    const updatedLoan = await prisma.$transaction(async (tx) => {
      const loanRows = await tx.$queryRaw<
        Array<{ id: string; poolItemId: string; qty: number; returnedAt: Date | null }>
      >`
        SELECT "id", "poolItemId", "qty", "returnedAt"
        FROM "TicketLoan"
        WHERE "id" = ${loanId} AND "ticketId" = ${ticketId}
        FOR UPDATE
      `;
      const loan = loanRows[0];
      if (!loan) throw new Error("NOT_FOUND");
      if (loan.returnedAt) throw new Error("ALREADY_RETURNED");

      await tx.$queryRaw`
        SELECT "id" FROM "PoolItem" WHERE "id" = ${loan.poolItemId} FOR UPDATE
      `;

      await tx.poolItem.update({
        where: { id: loan.poolItemId },
        data: { availableQty: { increment: loan.qty } },
      });

      return tx.ticketLoan.update({
        where: { id: loanId },
        data: { returnedAt: new Date(), returnedById: user.id },
        include: {
          poolItem: { select: { id: true, code: true, name: true, category: true } },
        },
      });
    });

    await recordAuditLog({
      userId: user.id,
      action: "LOANER_RETURNED",
      targetType: "TicketLoan",
      targetId: updatedLoan.id,
      metadata: { ticketId, poolItemId: updatedLoan.poolItemId, qty: updatedLoan.qty },
    });

    return NextResponse.json({ loan: updatedLoan });
  } catch (err) {
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return NextResponse.json({ error: "Loaner tidak ditemukan." }, { status: 404 });
    }
    if (err instanceof Error && err.message === "ALREADY_RETURNED") {
      return NextResponse.json({ error: "Unit loaner sudah dikembalikan." }, { status: 409 });
    }
    throw err;
  }
}
