import { NextRequest, NextResponse } from "next/server";
import { LogbookFrequency, LogbookStatus } from "@prisma/client";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser } from "@/lib/rbac";

const VALID_FREQ = new Set<LogbookFrequency>([
  "HARIAN",
  "MINGGUAN",
  "BULANAN",
  "ENAM_BULAN",
]);
const VALID_STATUS = new Set<LogbookStatus>(["PATUH", "PERLU_TINDAK_LANJUT"]);

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sppgId = req.nextUrl.searchParams.get("sppgId")?.trim();
  const sppgWhere = buildSppgWhereForUser(user);

  const entries = await prisma.logbookEntry.findMany({
    where: {
      ...(sppgId ? { sppgId } : {}),
      sppg: sppgWhere,
    },
    include: {
      sppg: { select: { code: true, name: true } },
      user: { select: { name: true, role: true } },
    },
    orderBy: { checkDate: "desc" },
    take: 50,
  });

  return NextResponse.json({ entries });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role === "kppg") {
    return NextResponse.json({ error: "Forbidden (Read-Only)" }, { status: 403 });
  }

  const body = await req.json();
  const sppgId = String(body?.sppgId ?? "").trim();
  const frequency = String(body?.frequency ?? "HARIAN") as LogbookFrequency;
  const status = String(body?.status ?? "PATUH") as LogbookStatus;
  const notes = String(body?.notes ?? "").trim();

  if (!sppgId || !VALID_FREQ.has(frequency) || !VALID_STATUS.has(status) || !notes) {
    return NextResponse.json(
      { error: "SPPG, frekuensi, status, dan catatan wajib diisi." },
      { status: 400 }
    );
  }

  const sppg = await prisma.sppg.findFirst({
    where: { AND: [{ id: sppgId }, buildSppgWhereForUser(user)] },
    select: { id: true, code: true },
  });
  if (!sppg) {
    return NextResponse.json({ error: "SPPG tidak ditemukan." }, { status: 404 });
  }

  const entry = await prisma.logbookEntry.create({
    data: {
      sppgId: sppg.id,
      userId: user.id,
      frequency,
      status,
      notes,
    },
    include: {
      sppg: { select: { code: true, name: true } },
      user: { select: { name: true, role: true } },
    },
  });

  await recordAuditLog({
    userId: user.id,
    action: "LOGBOOK_RECORDED",
    targetType: "LogbookEntry",
    targetId: entry.id,
    metadata: { sppgCode: sppg.code, frequency, status },
  });

  return NextResponse.json({ entry }, { status: 201 });
}
