import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser } from "@/lib/rbac";
import { AppShell } from "@/components/AppShell";
import { ComplianceView } from "@/components/ComplianceView";

export default async function CompliancePage({
  searchParams,
}: {
  searchParams: Promise<{ sppgId?: string; tab?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { sppgId, tab } = await searchParams;

  const sppgs = await prisma.sppg.findMany({
    where: buildSppgWhereForUser(user),
    include: { tenant: { select: { name: true } } },
    orderBy: [{ cluster: "asc" }, { code: "asc" }],
  });

  return (
    <AppShell user={user}>
      <ComplianceView
        canEdit={user.role !== "kppg"}
        initialSelectedSppgId={sppgId}
        initialTab={tab === "AREAS" || tab === "BAST" ? tab : "LOGBOOK"}
        sppgOptions={sppgs.map((s) => ({
          id: s.id,
          code: s.code,
          name: s.name,
          cluster: s.cluster,
          address: s.address,
          tenantName: s.tenant.name,
          nvrLocalIp: s.nvrLocalIp,
          tailscaleIp: s.tailscaleIp,
          cameraActiveCount: s.cameraActiveCount,
          nvrRetentionDays: s.nvrRetentionDays,
          speedDownMbps: s.speedDownMbps,
          speedUpMbps: s.speedUpMbps,
        }))}
      />
    </AppShell>
  );
}
