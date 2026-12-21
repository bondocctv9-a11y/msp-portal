import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser, canAccessPools } from "@/lib/rbac";
import { AppShell } from "@/components/AppShell";
import {
  RemoteAccessView,
  type RemoteSppgRow,
  type TechWgPeerRow,
} from "@/components/RemoteAccessView";

export const dynamic = "force-dynamic";

export default async function RemoteAccessPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!canAccessPools(user.role)) redirect("/fleet");

  const [sppgRows, peerRows] = await Promise.all([
    prisma.sppg.findMany({
      where: buildSppgWhereForUser(user),
      include: { tenant: { select: { name: true } } },
      orderBy: [{ wgOk: "desc" }, { cluster: "asc" }, { code: "asc" }],
    }),
    prisma.technicianWgPeer.findMany({
      where: user.role === "superadmin" ? undefined : { userId: user.id },
      include: { user: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const initialSppgs: RemoteSppgRow[] = sppgRows.map((s) => ({
    id: s.id,
    code: s.code,
    name: s.name,
    cluster: s.cluster,
    tenantName: s.tenant.name,
    wgIp: s.wgIp,
    wgOk: s.wgOk,
    tailscaleIp: s.tailscaleIp,
    tailscaleOk: s.tailscaleOk,
    lastSeenAt: s.lastSeenAt ? s.lastSeenAt.toISOString() : null,
  }));

  const initialPeers: TechWgPeerRow[] = peerRows.map((p) => ({
    id: p.id,
    label: p.label,
    wgIp: p.wgIp,
    wgPublicKey: p.wgPublicKey,
    isActive: p.isActive,
    createdAt: p.createdAt.toISOString(),
    userName: p.user.name,
    userEmail: p.user.email,
  }));

  return (
    <AppShell user={user}>
      <RemoteAccessView
        initialSppgs={initialSppgs}
        initialPeers={initialPeers}
        currentUserRole={user.role}
        wgEndpoint={process.env.WG_SERVER_ENDPOINT?.trim() || "wg.fastkho.online:51820"}
        wgSubnet={process.env.WG_SUBNET_CIDR?.trim() || "10.200.0.0/24"}
      />
    </AppShell>
  );
}
