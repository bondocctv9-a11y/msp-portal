import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * Daftar peer WireGuard aktif untuk disinkronkan oleh cron wg syncconf di LXC 101.
 * Dilindungi header x-cron-secret.
 */
export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const provided = req.headers.get("x-cron-secret")?.trim();

  if (!cronSecret || provided !== cronSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const peers = await prisma.sppg.findMany({
    where: {
      wgEnabled: true,
      wgIp: { not: null },
      wgPublicKey: { not: null },
    },
    select: {
      code: true,
      wgIp: true,
      wgPublicKey: true,
    },
    orderBy: { code: "asc" },
  });

  return NextResponse.json({ peers });
}
