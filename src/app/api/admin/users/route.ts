import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/crypto";
import { canManageMasterData } from "@/lib/rbac";

const ALLOWED_ROLES = new Set<Role>(["superadmin", "teknisi", "admin_sppg", "kppg"]);

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageMasterData(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      tenantId: true,
      assignedClusters: true,
      assignedSppgIds: true,
      isActive: true,
      createdAt: true,
      tenant: { select: { code: true, name: true } },
    },
    orderBy: [{ role: "asc" }, { email: "asc" }],
  });

  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageMasterData(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const email = String(body?.email ?? "").trim().toLowerCase();
  const name = String(body?.name ?? "").trim();
  const password = String(body?.password ?? "");
  const role = String(body?.role ?? "") as Role;
  const tenantId = body?.tenantId ? String(body.tenantId).trim() : null;
  const assignedClusters = Array.isArray(body?.assignedClusters)
    ? body.assignedClusters.map((c: unknown) => String(c).trim()).filter(Boolean)
    : [];

  if (!email || !name || password.length < 8 || !ALLOWED_ROLES.has(role)) {
    return NextResponse.json(
      { error: "Data tidak valid (password min. 8 karakter dan role wajib sesuai)." },
      { status: 400 }
    );
  }

  if (role === "admin_sppg" && !tenantId) {
    return NextResponse.json(
      { error: "User role admin_sppg wajib terhubung ke Tenant/Yayasan." },
      { status: 400 }
    );
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: "Email sudah terdaftar." }, { status: 409 });
  }

  const created = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash: hashPassword(password),
      role,
      tenantId: role === "admin_sppg" ? tenantId : null,
      assignedClusters: role === "teknisi" ? assignedClusters : [],
      isActive: true,
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      tenantId: true,
      assignedClusters: true,
      isActive: true,
      createdAt: true,
      tenant: { select: { code: true, name: true } },
    },
  });

  await recordAuditLog({
    userId: user.id,
    action: "USER_CREATED",
    targetType: "User",
    targetId: created.id,
    metadata: { email: created.email, role: created.role },
  });

  return NextResponse.json({ user: created }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageMasterData(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const targetUserId = String(body?.userId ?? "").trim();
  if (!targetUserId) {
    return NextResponse.json({ error: "userId wajib diisi." }, { status: 400 });
  }

  const data: {
    isActive?: boolean;
    passwordHash?: string;
    assignedClusters?: string[];
  } = {};

  if (typeof body?.isActive === "boolean") {
    if (targetUserId === user.id && !body.isActive) {
      return NextResponse.json(
        { error: "Tidak dapat menonaktifkan akun sendiri." },
        { status: 400 }
      );
    }
    data.isActive = body.isActive;
  }

  if (typeof body?.newPassword === "string" && body.newPassword.length > 0) {
    if (body.newPassword.length < 8) {
      return NextResponse.json(
        { error: "Password baru minimal 8 karakter." },
        { status: 400 }
      );
    }
    data.passwordHash = hashPassword(body.newPassword);
  }

  if (Array.isArray(body?.assignedClusters)) {
    data.assignedClusters = body.assignedClusters
      .map((c: unknown) => String(c).trim())
      .filter(Boolean);
  }

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data,
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      assignedClusters: true,
      tenant: { select: { code: true, name: true } },
    },
  });

  if (data.isActive === false) {
    await prisma.session.deleteMany({ where: { userId: targetUserId } });
  }

  await recordAuditLog({
    userId: user.id,
    action: "USER_UPDATED",
    targetType: "User",
    targetId: updated.id,
    metadata: {
      isActive: data.isActive,
      passwordReset: Boolean(data.passwordHash),
      assignedClusters: data.assignedClusters,
    },
  });

  return NextResponse.json({ user: updated });
}
