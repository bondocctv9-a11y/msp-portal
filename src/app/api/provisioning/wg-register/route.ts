import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashToken } from "@/lib/crypto";
import { recordAuditLog } from "@/lib/auth";

/**
 * Auto-register WireGuard peer dari bootstrap-minipc.sh (autentikasi X-SPPG-Token).
 * Mengalokasikan IP otomatis di subnet 10.200.0.x (tidak pernah 10.128.*.* milik Tailscale BGN).
 */
export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get("x-sppg-token")?.trim();
    if (!token) {
      return NextResponse.json({ error: "Missing X-SPPG-Token header" }, { status: 401 });
    }

    const body = await req.json();
    const sppgCode = String(body?.sppgId ?? "").trim();
    const wgPublicKey = String(body?.wgPublicKey ?? "").trim();

    if (!sppgCode || !wgPublicKey || wgPublicKey.length < 32) {
      return NextResponse.json(
        { error: "sppgId dan wgPublicKey valid wajib diisi." },
        { status: 400 }
      );
    }

    const sppg = await prisma.sppg.findUnique({ where: { code: sppgCode } });
    if (!sppg) {
      return NextResponse.json({ error: `SPPG ${sppgCode} tidak terdaftar.` }, { status: 404 });
    }

    if (sppg.apiTokenHash !== hashToken(token)) {
      return NextResponse.json({ error: "Token SPPG tidak valid." }, { status: 403 });
    }

    let assignedIp = sppg.wgIp;
    if (!assignedIp) {
      const usedRows = await prisma.sppg.findMany({
        where: { wgIp: { not: null } },
        select: { wgIp: true },
      });
      const usedSet = new Set(usedRows.map((r) => r.wgIp));
      for (let host = 10; host <= 250; host += 1) {
        const candidate = `10.200.0.${host}`;
        if (!usedSet.has(candidate)) {
          assignedIp = candidate;
          break;
        }
      }
      if (!assignedIp) {
        return NextResponse.json(
          { error: "Subnet WireGuard 10.200.0.0/24 sudah penuh." },
          { status: 409 }
        );
      }
    }

    await prisma.sppg.update({
      where: { id: sppg.id },
      data: {
        wgEnabled: true,
        wgIp: assignedIp,
        wgPublicKey,
      },
    });

    await recordAuditLog({
      action: "SPPG_WG_AUTO_REGISTERED",
      targetType: "Sppg",
      targetId: sppg.id,
      metadata: { code: sppg.code, wgIp: assignedIp },
    });

    return NextResponse.json({
      ok: true,
      wgIp: assignedIp,
      wgServerPub: process.env.WG_SERVER_PUBLIC_KEY?.trim() ?? "",
      wgEndpoint: process.env.WG_SERVER_ENDPOINT?.trim() ?? "wg.fastkho.online:51820",
      wgSubnet: process.env.WG_SUBNET_CIDR?.trim() ?? "10.200.0.0/24",
    });
  } catch (err) {
    console.error("wg-register error:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
