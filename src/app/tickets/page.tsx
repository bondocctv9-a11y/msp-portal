import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  buildPoolWhereForUser,
  buildSppgWhereForUser,
  canAccessPools,
  canResolveAlerts,
} from "@/lib/rbac";
import { AppShell } from "@/components/AppShell";
import { TicketsView, type TicketRow } from "@/components/TicketsView";

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ sppgId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { sppgId } = await searchParams;

  const sppgWhere = buildSppgWhereForUser(user);
  const usePools = canAccessPools(user.role);

  const [tickets, sppgs, pools] = await Promise.all([
    prisma.ticket.findMany({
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
        assignedTo: { select: { name: true } },
        loans: {
          include: {
            poolItem: {
              select: { id: true, code: true, name: true, category: true },
            },
          },
          orderBy: { dispatchedAt: "desc" },
        },
      },
      orderBy: [{ status: "asc" }, { slaDueAt: "asc" }],
      take: 100,
    }),
    prisma.sppg.findMany({
      where: sppgWhere,
      select: { id: true, code: true, name: true, cluster: true },
      orderBy: { code: "asc" },
    }),
    usePools
      ? prisma.poolItem.findMany({
          where: buildPoolWhereForUser(user),
          select: { id: true, code: true, name: true, cluster: true, availableQty: true },
          orderBy: { code: "asc" },
        })
      : Promise.resolve([]),
  ]);

  const initialTickets: TicketRow[] = tickets.map((t) => ({
    id: t.id,
    code: t.code,
    title: t.title,
    description: t.description,
    priority: t.priority,
    status: t.status,
    slaDueAt: t.slaDueAt.toISOString(),
    resolvedAt: t.resolvedAt ? t.resolvedAt.toISOString() : null,
    resolutionNote: t.resolutionNote,
    sppg: {
      id: t.sppg.id,
      code: t.sppg.code,
      name: t.sppg.name,
      cluster: t.sppg.cluster,
      tenantName: t.sppg.tenant.name,
    },
    assignedToName: t.assignedTo?.name ?? null,
    // Zero Data Leakage: hanya kirim data loaner pool ke superadmin/teknisi
    ...(usePools
      ? {
          loans: t.loans.map((l) => ({
            id: l.id,
            qty: l.qty,
            dispatchedAt: l.dispatchedAt.toISOString(),
            returnedAt: l.returnedAt ? l.returnedAt.toISOString() : null,
            poolItem: l.poolItem,
          })),
        }
      : {}),
  }));

  return (
    <AppShell user={user}>
      <TicketsView
        initialTickets={initialTickets}
        sppgOptions={sppgs}
        poolOptions={pools}
        initialSppgId={sppgId}
        canManage={canResolveAlerts(user.role)}
        canCreate={user.role !== "kppg"}
        canUsePools={usePools}
      />
    </AppShell>
  );
}
