import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";
import { AdminConsole } from "@/components/AdminConsole";

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "superadmin") redirect("/fleet");

  const [tenants, sppgs, audits] = await Promise.all([
    prisma.tenant.findMany({
      include: { _count: { select: { sppgs: true, users: true } } },
      orderBy: { code: "asc" },
    }),
    prisma.sppg.findMany({
      include: { tenant: { select: { id: true, name: true } } },
      orderBy: { code: "asc" },
    }),
    prisma.auditLog.findMany({
      include: { user: { select: { email: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return (
    <AppShell user={user}>
      <AdminConsole
        initialTenants={tenants.map((t) => ({
          id: t.id,
          code: t.code,
          name: t.name,
          picName: t.picName,
          picPhone: t.picPhone,
          _count: t._count,
        }))}
        initialSppgs={sppgs.map((s) => ({
          id: s.id,
          code: s.code,
          name: s.name,
          cluster: s.cluster,
          address: s.address,
          nvrLocalIp: s.nvrLocalIp,
          targetCameraCount: s.targetCameraCount,
          tenantId: s.tenantId,
          tenantName: s.tenant.name,
        }))}
        initialAudits={audits.map((a) => ({
          id: a.id,
          action: a.action,
          targetType: a.targetType,
          targetId: a.targetId,
          metadata: a.metadata,
          userEmail: a.user?.email ?? null,
          createdAt: a.createdAt.toISOString(),
        }))}
      />
    </AppShell>
  );
}
