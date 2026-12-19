import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";
import { UsersAdmin } from "@/components/UsersAdmin";

export default async function AdminUsersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "superadmin") redirect("/fleet");

  const [users, tenants, sppgClusters] = await Promise.all([
    prisma.user.findMany({
      include: { tenant: { select: { name: true } } },
      orderBy: [{ role: "asc" }, { email: "asc" }],
    }),
    prisma.tenant.findMany({
      select: { id: true, code: true, name: true },
      orderBy: { code: "asc" },
    }),
    prisma.sppg.findMany({
      select: { cluster: true },
      distinct: ["cluster"],
      orderBy: { cluster: "asc" },
    }),
  ]);

  return (
    <AppShell user={user}>
      <UsersAdmin
        currentUserId={user.id}
        tenants={tenants}
        clusterSuggestions={sppgClusters.map((c) => c.cluster)}
        initialUsers={users.map((u) => ({
          id: u.id,
          email: u.email,
          name: u.name,
          role: u.role,
          tenantId: u.tenantId,
          assignedClusters: u.assignedClusters,
          isActive: u.isActive,
          tenantName: u.tenant?.name ?? null,
        }))}
      />
    </AppShell>
  );
}
