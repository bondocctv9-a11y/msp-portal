import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashToken } from "@/lib/crypto";

/**
 * Mengembalikan daftar kamera lokal ({ code, ip }) untuk auto-sync /etc/sppg-cameras.conf
 * oleh sppg-telemetry-agent.sh. Diamankan dengan header X-SPPG-Token.
 */
export async function GET(req: NextRequest) {
  const token = req.headers.get("x-sppg-token")?.trim();
  const sppgCode = req.nextUrl.searchParams.get("sppgId")?.trim();

  if (!token) {
    return NextResponse.json({ error: "Missing X-SPPG-Token header" }, { status: 401 });
  }

  const sppg = await prisma.sppg.findFirst({
    where: {
      apiTokenHash: hashToken(token),
      ...(sppgCode ? { code: sppgCode } : {}),
    },
    select: { id: true, code: true },
  });

  if (!sppg) {
    return NextResponse.json({ error: "Token atau SPPG tidak valid." }, { status: 403 });
  }

  const rows = await prisma.areaChecklist.findMany({
    where: {
      sppgId: sppg.id,
      localIp: { not: null },
    },
    select: {
      cameraCode: true,
      localIp: true,
    },
    orderBy: { areaNumber: "asc" },
  });

  const cameras = rows
    .filter((r) => r.localIp && r.localIp.trim().length > 0)
    .map((r) => ({ code: r.cameraCode, ip: r.localIp!.trim() }));

  return NextResponse.json({ ok: true, sppgCode: sppg.code, cameras });
}
