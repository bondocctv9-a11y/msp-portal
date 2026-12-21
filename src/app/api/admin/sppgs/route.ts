import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateRandomToken, hashToken } from "@/lib/crypto";
import { canManageMasterData } from "@/lib/rbac";

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageMasterData(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const code = String(body?.code ?? "").trim().toUpperCase();
  const name = String(body?.name ?? "").trim();
  const tenantId = String(body?.tenantId ?? "").trim();
  const cluster = String(body?.cluster ?? "").trim();
  const address = body?.address ? String(body.address).trim() : null;
  const mapLocation = body?.mapLocation ? String(body.mapLocation).trim() : null;
  const picName = body?.picName ? String(body.picName).trim() : null;
  const picPhone = body?.picPhone ? String(body.picPhone).trim() : null;
  const ispProvider = body?.ispProvider ? String(body.ispProvider).trim() : null;
  const lanTopology = body?.lanTopology ? String(body.lanTopology).trim() : "DIRECT_ROUTER";
  const nvrLocalIp = body?.nvrLocalIp ? String(body.nvrLocalIp).trim() : null;
  const targetCameraCount = Number(body?.targetCameraCount ?? 10);

  if (!code || !name || !tenantId || !cluster) {
    return NextResponse.json(
      { error: "Kode SPPG, Nama, Tenant, dan Klaster wajib diisi." },
      { status: 400 }
    );
  }

  const exists = await prisma.sppg.findUnique({ where: { code } });
  if (exists) {
    return NextResponse.json(
      { error: `Kode SPPG ${code} sudah terdaftar.` },
      { status: 409 }
    );
  }

  const rawToken = generateRandomToken("sppg");
  const sppg = await prisma.sppg.create({
    data: {
      code,
      name,
      tenantId,
      cluster,
      address,
      mapLocation,
      picName,
      picPhone,
      ispProvider,
      lanTopology,
      nvrLocalIp,
      targetCameraCount:
        Number.isFinite(targetCameraCount) && targetCameraCount >= 1
          ? Math.floor(targetCameraCount)
          : 10,
      apiTokenHash: hashToken(rawToken),
    },
    include: { tenant: { select: { id: true, code: true, name: true } } },
  });

  await recordAuditLog({
    userId: user.id,
    action: "SPPG_CREATED",
    targetType: "Sppg",
    targetId: sppg.id,
    metadata: { code, name, cluster, tenant: sppg.tenant.code },
  });

  const { apiTokenHash: _hidden, ...safeSppg } = sppg;
  return NextResponse.json({ sppg: safeSppg, rawToken }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageMasterData(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const sppgId = String(body?.sppgId ?? "").trim();
  const action = String(body?.action ?? "rotate_token").trim();

  if (!sppgId) {
    return NextResponse.json({ error: "sppgId wajib diisi." }, { status: 400 });
  }

  if (action === "update") {
    const name = String(body?.name ?? "").trim();
    const cluster = String(body?.cluster ?? "").trim();
    const tenantId = String(body?.tenantId ?? "").trim();
    const address = body?.address !== undefined ? (String(body.address).trim() || null) : undefined;
    const mapLocation =
      body?.mapLocation !== undefined ? (String(body.mapLocation).trim() || null) : undefined;
    const picName = body?.picName !== undefined ? (String(body.picName).trim() || null) : undefined;
    const picPhone =
      body?.picPhone !== undefined ? (String(body.picPhone).trim() || null) : undefined;
    const ispProvider =
      body?.ispProvider !== undefined ? (String(body.ispProvider).trim() || null) : undefined;
    const lanTopology =
      body?.lanTopology !== undefined ? (String(body.lanTopology).trim() || "DIRECT_ROUTER") : undefined;
    const nvrLocalIp =
      body?.nvrLocalIp !== undefined ? (String(body.nvrLocalIp).trim() || null) : undefined;
    const targetCameraCount =
      body?.targetCameraCount !== undefined ? Number(body.targetCameraCount) : undefined;

    if (!name || !cluster || !tenantId) {
      return NextResponse.json(
        { error: "Nama SPPG, Klaster, dan Tenant wajib diisi." },
        { status: 400 }
      );
    }

    const updated = await prisma.sppg.update({
      where: { id: sppgId },
      data: {
        name,
        cluster,
        tenantId,
        ...(address !== undefined ? { address } : {}),
        ...(mapLocation !== undefined ? { mapLocation } : {}),
        ...(picName !== undefined ? { picName } : {}),
        ...(picPhone !== undefined ? { picPhone } : {}),
        ...(ispProvider !== undefined ? { ispProvider } : {}),
        ...(lanTopology !== undefined ? { lanTopology } : {}),
        ...(nvrLocalIp !== undefined ? { nvrLocalIp } : {}),
        ...(targetCameraCount !== undefined &&
        Number.isFinite(targetCameraCount) &&
        targetCameraCount >= 1
          ? { targetCameraCount: Math.floor(targetCameraCount) }
          : {}),
      },
      include: { tenant: { select: { id: true, code: true, name: true } } },
    });

    await recordAuditLog({
      userId: user.id,
      action: "SPPG_UPDATED",
      targetType: "Sppg",
      targetId: updated.id,
      metadata: {
        code: updated.code,
        name: updated.name,
        cluster: updated.cluster,
        targetCameraCount: updated.targetCameraCount,
      },
    });

    const { apiTokenHash: _hidden, ...safeSppg } = updated;
    return NextResponse.json({ sppg: safeSppg });
  }

  // Default: rotate_token
  const rawToken = generateRandomToken("sppg");
  const sppg = await prisma.sppg.update({
    where: { id: sppgId },
    data: { apiTokenHash: hashToken(rawToken) },
    select: { id: true, code: true, name: true },
  });

  await recordAuditLog({
    userId: user.id,
    action: "SPPG_TOKEN_ROTATED",
    targetType: "Sppg",
    targetId: sppg.id,
    metadata: { code: sppg.code },
  });

  return NextResponse.json({ sppg, rawToken });
}
