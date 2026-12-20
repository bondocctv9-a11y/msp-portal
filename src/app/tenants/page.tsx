import { redirect } from "next/navigation";
import { TenantStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";
import { TenantsView, type TenantListRow } from "@/components/TenantsView";

export default async function TenantsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "superadmin") redirect("/fleet");

  const tenants = await prisma.tenant.findMany({
    where: { status: { not: TenantStatus.DRAFT } },
    include: {
      sppgs: { select: { id: true, goLiveAt: true } },
      _count: {
        select: { users: true },
      },
      users: {
        where: { role: "admin_sppg" },
        select: { id: true },
      },
    },
    orderBy: { code: "asc" },
  });

  const initialTenants: TenantListRow[] = tenants.map((t) => ({
    id: t.id,
    code: t.code,
    name: t.name,
    status: t.status,
    picName: t.picName,
    picPhone: t.picPhone,
    sppgTotal: t.sppgs.length,
    sppgGoLive: t.sppgs.filter((s) => s.goLiveAt !== null).length,
    clientUserCount: t.users.length,
    totalUserCount: t._count.users,
  }));

  return (
    <AppShell user={user}>
      <TenantsView initialTenants={initialTenants} />
    </AppShell>
  );
}
