import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  buildPoolWhereForUser,
  canAccessPools,
  canManageMasterData,
} from "@/lib/rbac";
import { AppShell } from "@/components/AppShell";
import { PoolsView, type PoolRow } from "@/components/PoolsView";

export default async function PoolsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!canAccessPools(user.role)) redirect("/fleet");

  const rows = await prisma.poolItem.findMany({
    where: buildPoolWhereForUser(user),
    include: {
      loans: {
        where: { returnedAt: null },
        include: {
          ticket: {
            select: {
              code: true,
              sppg: { select: { code: true } },
            },
          },
        },
      },
    },
    orderBy: [{ cluster: "asc" }, { category: "asc" }, { code: "asc" }],
  });

  const initialPools: PoolRow[] = rows.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    category: p.category,
    cluster: p.cluster,
    totalQty: p.totalQty,
    availableQty: p.availableQty,
    activeLoans: p.loans.map((l) => ({
      id: l.id,
      qty: l.qty,
      ticketCode: l.ticket.code,
      sppgCode: l.ticket.sppg.code,
    })),
  }));

  return (
    <AppShell user={user}>
      <PoolsView
        initialPools={initialPools}
        canCreate={canManageMasterData(user.role)}
      />
    </AppShell>
  );
}
