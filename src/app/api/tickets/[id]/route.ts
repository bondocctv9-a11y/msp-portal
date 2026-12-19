import { NextRequest, NextResponse } from "next/server";
import { TicketStatus } from "@prisma/client";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser, canResolveAlerts } from "@/lib/rbac";

const VALID_STATUSES = new Set<TicketStatus>([
  "OPEN",
  "ASSIGNED",
  "IN_PROGRESS",
  "WAITING_PART",
  "RESOLVED",
  "CLOSED",
]);

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canResolveAlerts(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const body = await req.json();
  const status = body?.status ? (String(body.status) as TicketStatus) : undefined;
  const resolutionNote =
    body?.resolutionNote !== undefined ? String(body.resolutionNote).trim() : undefined;
  const assignedToId =
    body?.assignedToId !== undefined ? (body.assignedToId ? String(body.assignedToId) : null) : undefined;

  if (status && !VALID_STATUSES.has(status)) {
    return NextResponse.json({ error: "Status tiket tidak valid." }, { status: 400 });
  }

  const existing = await prisma.ticket.findFirst({
    where: { id, sppg: buildSppgWhereForUser(user) },
  });
  if (!existing) {
    return NextResponse.json({ error: "Tiket tidak ditemukan." }, { status: 404 });
  }

  const data: {
    status?: TicketStatus;
    resolutionNote?: string;
    assignedToId?: string | null;
    resolvedAt?: Date | null;
    closedAt?: Date | null;
  } = {};

  if (status) {
    data.status = status;
    if (status === "RESOLVED") data.resolvedAt = new Date();
    if (status === "CLOSED") data.closedAt = new Date();
  }
  if (resolutionNote !== undefined) data.resolutionNote = resolutionNote;
  if (assignedToId !== undefined) data.assignedToId = assignedToId;

  const updated = await prisma.ticket.update({
    where: { id },
    data,
    include: {
      assignedTo: { select: { id: true, name: true, email: true } },
    },
  });

  await recordAuditLog({
    userId: user.id,
    action: "TICKET_UPDATED",
    targetType: "Ticket",
    targetId: id,
    metadata: { status, resolutionNote, assignedToId },
  });

  return NextResponse.json({ ticket: updated });
}
