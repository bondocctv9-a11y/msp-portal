import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser, canAccessPools } from "@/lib/rbac";
import { AppShell } from "@/components/AppShell";
import { OnboardingWizard } from "@/components/OnboardingWizard";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ sppgId?: string; tenantId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!canAccessPools(user.role)) redirect("/fleet");

  const { sppgId, tenantId } = await searchParams;
  const isSuperadmin = user.role === "superadmin";

  const [tenants, sppgs] = await Promise.all([
    isSuperadmin
      ? prisma.tenant.findMany({
          include: {
            _count: {
              select: {
                users: { where: { role: "admin_sppg" } },
              },
            },
          },
          orderBy: { code: "asc" },
        })
      : Promise.resolve([]),
    prisma.sppg.findMany({
      where: buildSppgWhereForUser(user),
      include: {
        tenant: {
          select: {
            name: true,
            _count: { select: { users: { where: { role: "admin_sppg" } } } },
          },
        },
        areaChecks: { where: { isCovered: true }, select: { id: true } },
      },
      orderBy: [{ goLiveAt: "asc" }, { createdAt: "desc" }],
    }),
  ]);

  return (
    <AppShell user={user}>
      <OnboardingWizard
        isSuperadmin={isSuperadmin}
        initialSppgId={sppgId}
        initialTenantId={tenantId}
        initialTenants={tenants.map((t) => ({
          id: t.id,
          code: t.code,
          name: t.name,
          picName: t.picName,
          picPhone: t.picPhone,
          clientUserCount: t._count.users,
        }))}
        initialSppgs={sppgs.map((s) => ({
          id: s.id,
          code: s.code,
          name: s.name,
          cluster: s.cluster,
          tenantId: s.tenantId,
          tenantName: s.tenant.name,
          nvrLocalIp: s.nvrLocalIp,
          lastSeenAt: s.lastSeenAt ? s.lastSeenAt.toISOString() : null,
          goLiveAt: s.goLiveAt ? s.goLiveAt.toISOString() : null,
          coveredAreasCount: s.areaChecks.length,
          clientUserCount: s.tenant._count.users,
        }))}
      />
    </AppShell>
  );
}
