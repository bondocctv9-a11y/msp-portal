import type { Prisma, Role } from "@prisma/client";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  tenantId: string | null;
  assignedClusters: string[];
  assignedSppgIds: string[];
}

/**
 * Membangun filter Prisma `SppgWhereInput` sesuai batas RBAC & Zero Data Leakage.
 */
export function buildSppgWhereForUser(user: SessionUser): Prisma.SppgWhereInput {
  switch (user.role) {
    case "superadmin":
    case "kppg":
      return {};
    case "teknisi": {
      const orConditions: Prisma.SppgWhereInput[] = [];
      if (user.assignedClusters.length > 0) {
        orConditions.push({ cluster: { in: user.assignedClusters } });
      }
      if (user.assignedSppgIds.length > 0) {
        orConditions.push({ id: { in: user.assignedSppgIds } });
      }
      return orConditions.length > 0 ? { OR: orConditions } : { id: "__none__" };
    }
    case "admin_sppg": {
      if (!user.tenantId) return { id: "__none__" };
      if (user.assignedSppgIds.length > 0) {
        return {
          tenantId: user.tenantId,
          id: { in: user.assignedSppgIds },
        };
      }
      return { tenantId: user.tenantId };
    }
    default:
      return { id: "__none__" };
  }
}

export function canManageMasterData(role: Role): boolean {
  return role === "superadmin";
}

export function canResolveAlerts(role: Role): boolean {
  return role === "superadmin" || role === "teknisi";
}

export function canAccessPools(role: Role): boolean {
  return role === "superadmin" || role === "teknisi";
}

export function buildPoolWhereForUser(user: SessionUser): Prisma.PoolItemWhereInput {
  if (user.role === "superadmin") return {};
  if (user.role === "teknisi" && user.assignedClusters.length > 0) {
    return { cluster: { in: user.assignedClusters } };
  }
  return { id: "__none__" };
}
