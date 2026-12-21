import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser } from "@/lib/rbac";
import { CRITICAL_AREAS } from "@/lib/juknis";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sppgId = req.nextUrl.searchParams.get("sppgId")?.trim();
  if (!sppgId) {
    return NextResponse.json({ error: "sppgId wajib diisi." }, { status: 400 });
  }

  const sppg = await prisma.sppg.findFirst({
    where: { AND: [{ id: sppgId }, buildSppgWhereForUser(user)] },
    select: { id: true },
  });
  if (!sppg) {
    return NextResponse.json({ error: "SPPG tidak ditemukan." }, { status: 404 });
  }

  const saved = await prisma.areaChecklist.findMany({
    where: { sppgId },
    orderBy: { areaNumber: "asc" },
  });
  const savedMap = new Map(saved.map((a) => [a.areaNumber, a]));

  const areas = CRITICAL_AREAS.map((area) => {
    const existing = savedMap.get(area.areaNumber);
    return {
      areaNumber: area.areaNumber,
      areaName: area.name,
      hint: area.hint,
      cameraCode: existing?.cameraCode ?? area.defaultCam,
      localIp: existing?.localIp ?? "",
      isOnline: existing?.isOnline ?? null,
      lastCheckedAt: existing?.lastCheckedAt
        ? existing.lastCheckedAt.toISOString()
        : null,
      isCovered: existing?.isCovered ?? false,
      notes: existing?.notes ?? "",
    };
  });

  return NextResponse.json({ areas });
}

export async function PUT(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role === "kppg") {
    return NextResponse.json({ error: "Forbidden (Read-Only)" }, { status: 403 });
  }

  const body = await req.json();
  const sppgId = String(body?.sppgId ?? "").trim();
  const areaNumber = Number(body?.areaNumber ?? 0);
  const cameraCode = String(body?.cameraCode ?? "").trim().toUpperCase();
  const localIp =
    body?.localIp !== undefined
      ? String(body.localIp ?? "").trim() || null
      : undefined;
  const isCovered = Boolean(body?.isCovered);
  const notes = body?.notes ? String(body.notes).trim() : null;

  if (localIp && !/^(?:\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?$/.test(localIp)) {
    return NextResponse.json(
      { error: "Format IP kamera tidak valid (contoh: 192.168.1.11 atau 192.168.1.11:554)." },
      { status: 400 }
    );
  }

  const ref = CRITICAL_AREAS.find((a) => a.areaNumber === areaNumber);
  if (!sppgId || !ref || !cameraCode) {
    return NextResponse.json({ error: "Data checklist area tidak valid." }, { status: 400 });
  }

  const sppg = await prisma.sppg.findFirst({
    where: { AND: [{ id: sppgId }, buildSppgWhereForUser(user)] },
    select: { id: true, code: true },
  });
  if (!sppg) {
    return NextResponse.json({ error: "SPPG tidak ditemukan." }, { status: 404 });
  }

  const area = await prisma.areaChecklist.upsert({
    where: { sppgId_areaNumber: { sppgId, areaNumber } },
    update: {
      cameraCode,
      ...(localIp !== undefined ? { localIp } : {}),
      isCovered,
      notes,
    },
    create: {
      sppgId,
      areaNumber,
      areaName: ref.name,
      cameraCode,
      localIp: localIp ?? null,
      isCovered,
      notes,
    },
  });

  await recordAuditLog({
    userId: user.id,
    action: "AREA_CHECKLIST_UPDATED",
    targetType: "AreaChecklist",
    targetId: area.id,
    metadata: { sppgCode: sppg.code, areaNumber, cameraCode, localIp, isCovered },
  });

  return NextResponse.json({ area });
}
