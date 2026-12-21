import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * Daftar seluruh peer WireGuard aktif (Mini PC SPPG + perangkat teknisi)
 * untuk disinkronkan oleh cron wg syncconf di LXC 101.
 * Dilindungi header x-cron-secret.
 */
export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const provided = req.headers.get("x-cron-secret")?.trim();

  if (!cronSecret || provided !== cronSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [sppgPeers, techPeers] = await Promise.all([
    prisma.sppg.findMany({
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
    }),
    prisma.technicianWgPeer.findMany({
      where: { isActive: true },
      select: {
        label: true,
        wgIp: true,
        wgPublicKey: true,
        user: { select: { email: true } },
      },
      orderBy: { wgIp: "asc" },
    }),
  ]);

  const peers = [
    ...sppgPeers,
    ...techPeers.map((t) => ({
      code: `TECH-${t.user.email}-${t.label}`.replace(/[^a-zA-Z0-9._-]/g, "_"),
      wgIp: t.wgIp,
      wgPublicKey: t.wgPublicKey,
    })),
  ];

  return NextResponse.json({ peers });
}
