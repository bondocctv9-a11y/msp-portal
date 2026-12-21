import { prisma } from "./prisma";
import type { SessionUser } from "./rbac";
import { buildSppgWhereForUser } from "./rbac";
import type {
  WizardClientUser,
  WizardSppgRow,
  WizardTenantData,
} from "@/components/TenantWizard";

export async function loadTenantWizardData(tenantId: string, user: SessionUser) {
  const sppgWhere = buildSppgWhereForUser(user);

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: {
      sppgs: {
        where: user.role === "superadmin" ? undefined : sppgWhere,
        include: {
          areaChecks: { where: { isCovered: true }, select: { id: true } },
        },
        orderBy: { code: "asc" },
      },
      users: {
        where: { role: "admin_sppg" },
        select: { id: true, name: true, email: true, isActive: true },
        orderBy: { email: "asc" },
      },
    },
  });

  if (!tenant) return null;

  const initialTenant: WizardTenantData = {
    id: tenant.id,
    code: tenant.code,
    name: tenant.name,
    status: tenant.status,
    onboardingStep: tenant.onboardingStep,
    legalType: tenant.legalType,
    npwp: tenant.npwp ?? "",
    aktaOrNib: tenant.aktaOrNib ?? "",
    address: tenant.address ?? "",
    city: tenant.city ?? "",
    province: tenant.province ?? "",
    mapLocation: tenant.mapLocation ?? "",
    picName: tenant.picName ?? "",
    picPosition: tenant.picPosition ?? "",
    picPhone: tenant.picPhone ?? "",
    picEmail: tenant.picEmail ?? "",
    contractStart: tenant.contractStart
      ? tenant.contractStart.toISOString().slice(0, 10)
      : "",
    contractEnd: tenant.contractEnd
      ? tenant.contractEnd.toISOString().slice(0, 10)
      : "",
    notes: tenant.notes ?? "",
  };

  const initialSppgs: WizardSppgRow[] = tenant.sppgs.map((s) => ({
    id: s.id,
    code: s.code,
    name: s.name,
    cluster: s.cluster,
    address: s.address,
    mapLocation: s.mapLocation,
    picName: s.picName,
    picPhone: s.picPhone,
    ispProvider: s.ispProvider,
    lanTopology: s.lanTopology,
    nvrLocalIp: s.nvrLocalIp,
    targetCameraCount: s.targetCameraCount,
    lastSeenAt: s.lastSeenAt ? s.lastSeenAt.toISOString() : null,
    goLiveAt: s.goLiveAt ? s.goLiveAt.toISOString() : null,
    wgOk: s.wgOk,
    wgIp: s.wgIp,
    coveredAreasCount: s.areaChecks.length,
  }));

  const initialUsers: WizardClientUser[] = tenant.users;

  return { initialTenant, initialSppgs, initialUsers };
}
