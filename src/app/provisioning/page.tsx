import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser, canAccessPools } from "@/lib/rbac";
import { getEffectiveHealthStatus } from "@/lib/telemetry";
import { AppShell } from "@/components/AppShell";
import {
  ProvisioningView,
  type ProvisioningSppgRow,
} from "@/components/ProvisioningView";

export default async function ProvisioningPage({
  searchParams,
}: {
  searchParams: Promise<{ sppgId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!canAccessPools(user.role)) redirect("/fleet");

  const { sppgId } = await searchParams;

  const rows = await prisma.sppg.findMany({
    where: buildSppgWhereForUser(user),
    include: { tenant: { select: { name: true } } },
    orderBy: [{ cluster: "asc" }, { code: "asc" }],
  });

  const initialSppgs: ProvisioningSppgRow[] = rows.map((s) => ({
    id: s.id,
    code: s.code,
    name: s.name,
    cluster: s.cluster,
    tenantName: s.tenant.name,
    nvrLocalIp: s.nvrLocalIp,
    effectiveStatus: getEffectiveHealthStatus(s.healthStatus, s.lastSeenAt),
    lastSeenAt: s.lastSeenAt ? s.lastSeenAt.toISOString() : null,
    tailscaleOk: s.tailscaleOk,
    onvifAgentOk: s.onvifAgentOk,
    nvrReachable: s.nvrReachable,
    wgEnabled: s.wgEnabled,
    wgIp: s.wgIp,
    wgPublicKey: s.wgPublicKey,
  }));

  const wgServerEndpoint = process.env.WG_SERVER_ENDPOINT ?? "vpn-msp.domainkamu.id:51820";
  const wgServerPublicKey = process.env.WG_SERVER_PUBLIC_KEY ?? "<SERVER_WG_PUBLIC_KEY>";
  const wgSubnetCidr = process.env.WG_SUBNET_CIDR ?? "10.200.0.0/24";

  return (
    <AppShell user={user}>
      <ProvisioningView
        initialSppgs={initialSppgs}
        initialSelectedId={sppgId}
        wgServerEndpoint={wgServerEndpoint}
        wgServerPublicKey={wgServerPublicKey}
        wgSubnetCidr={wgSubnetCidr}
      />
    </AppShell>
  );
}
