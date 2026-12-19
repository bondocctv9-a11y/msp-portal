import { NextRequest, NextResponse } from "next/server";
import { TicketPriority } from "@prisma/client";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser, canAccessPools } from "@/lib/rbac";
import { sendAlertNotification } from "@/lib/notify";

const SLA_HOURS = 48;
const VALID_PRIORITIES = new Set<TicketPriority>(["CRITICAL", "HIGH", "MEDIUM", "LOW"]);

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sppgWhere = buildSppgWhereForUser(user);
  const includeLoans = canAccessPools(user.role);

  const tickets = await prisma.ticket.findMany({
    where: { sppg: sppgWhere },
    include: {
      sppg: {
        select: {
          id: true,
          code: true,
          name: true,
          cluster: true,
          tenant: { select: { name: true } },
        },
      },
      assignedTo: { select: { id: true, name: true, email: true } },
      ...(includeLoans
        ? {
            loans: {
              include: {
                poolItem: { select: { id: true, code: true, name: true, category: true } },
              },
              orderBy: { dispatchedAt: "desc" },
            },
          }
        : {}),
    },
    orderBy: [{ status: "asc" }, { slaDueAt: "asc" }],
    take: 100,
  });

  return NextResponse.json({ tickets });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role === "kppg") {
    return NextResponse.json({ error: "Forbidden (Read-Only)" }, { status: 403 });
  }

  const body = await req.json();
  const sppgId = String(body?.sppgId ?? "").trim();
  const title = String(body?.title ?? "").trim();
  const description = String(body?.description ?? "").trim();
  const priority = String(body?.priority ?? "HIGH").toUpperCase() as TicketPriority;
  const alertId = body?.alertId ? String(body.alertId).trim() : null;

  if (!sppgId || !title || !VALID_PRIORITIES.has(priority)) {
    return NextResponse.json(
      { error: "SPPG, judul tiket, dan prioritas wajib diisi." },
      { status: 400 }
    );
  }

  const sppgWhere = buildSppgWhereForUser(user);
  const sppg = await prisma.sppg.findFirst({
    where: { AND: [{ id: sppgId }, sppgWhere] },
    select: { id: true, code: true, name: true },
  });

  if (!sppg) {
    return NextResponse.json({ error: "SPPG tidak ditemukan atau di luar akses." }, { status: 404 });
  }

  const count = await prisma.ticket.count();
  const year = new Date().getFullYear();
  const code = `TKT-${year}-${String(count + 1).padStart(4, "0")}`;
  const slaDueAt = new Date(Date.now() + SLA_HOURS * 60 * 60 * 1000);

  const ticket = await prisma.ticket.create({
    data: {
      code,
      sppgId: sppg.id,
      alertId,
      title,
      description: description || title,
      priority,
      status: "OPEN",
      createdById: user.id,
      slaDueAt,
    },
    include: {
      sppg: {
        select: {
          id: true,
          code: true,
          name: true,
          cluster: true,
          tenant: { select: { name: true } },
        },
      },
      assignedTo: { select: { id: true, name: true, email: true } },
    },
  });

  await recordAuditLog({
    userId: user.id,
    action: "TICKET_CREATED",
    targetType: "Ticket",
    targetId: ticket.id,
    metadata: { code: ticket.code, sppgCode: sppg.code, priority, alertId },
  });

  if (priority === "CRITICAL") {
    await sendAlertNotification({
      title: `Tiket Baru ${ticket.code}`,
      message: `${title}\nSLA: < 48 jam (${slaDueAt.toLocaleString("id-ID")})`,
      severity: "CRITICAL",
      sppgCode: `${sppg.code} (${sppg.name})`,
    });
  }

  return NextResponse.json({ ticket }, { status: 201 });
}
