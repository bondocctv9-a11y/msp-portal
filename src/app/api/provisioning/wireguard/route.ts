import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser, canAccessPools } from "@/lib/rbac";

const IPV4_RE = /^(?:\d{1,3}\.){3}\d{1,3}$/;

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAccessPools(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const sppgId = String(body?.sppgId ?? "").trim();
  const wgEnabled = Boolean(body?.wgEnabled);
  const wgIp = body?.wgIp ? String(body.wgIp).trim() : null;
  const wgPublicKey = body?.wgPublicKey ? String(body.wgPublicKey).trim() : null;

  if (!sppgId) {
    return NextResponse.json({ error: "sppgId wajib diisi." }, { status: 400 });
  }
  if (wgIp && !IPV4_RE.test(wgIp)) {
    return NextResponse.json({ error: "Format IP WireGuard tidak valid (contoh: 10.200.0.11)." }, { status: 400 });
  }
  if (wgIp && wgIp.startsWith("10.128.")) {
    return NextResponse.json(
      { error: "Jangan gunakan subnet 10.128.*.* karena dicadangkan untuk Tailscale BGN." },
      { status: 400 }
    );
  }

  const sppg = await prisma.sppg.findFirst({
    where: { AND: [{ id: sppgId }, buildSppgWhereForUser(user)] },
    select: { id: true, code: true },
  });

  if (!sppg) {
    return NextResponse.json(
      { error: "SPPG tidak ditemukan atau di luar klaster Anda." },
      { status: 404 }
    );
  }

  const updated = await prisma.sppg.update({
    where: { id: sppg.id },
    data: { wgEnabled, wgIp, wgPublicKey },
    select: {
      id: true,
      code: true,
      wgEnabled: true,
      wgIp: true,
      wgPublicKey: true,
    },
  });

  await recordAuditLog({
    userId: user.id,
    action: "SPPG_WIREGUARD_UPDATED",
    targetType: "Sppg",
    targetId: sppg.id,
    metadata: { code: sppg.code, wgEnabled, wgIp, hasPubKey: Boolean(wgPublicKey) },
  });

  return NextResponse.json({ sppg: updated });
}
