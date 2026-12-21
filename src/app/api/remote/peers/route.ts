import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessPools } from "@/lib/rbac";

function generateWireGuardKeyPair(): { privateKey: string; publicKey: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("x25519");
  // Raw 32-byte key ada di bagian akhir PKCS8 DER (16-byte header) dan SPKI DER (12-byte header)
  const privDer = privateKey.export({ type: "pkcs8", format: "der" });
  const pubDer = publicKey.export({ type: "spki", format: "der" });
  return {
    privateKey: privDer.subarray(privDer.length - 32).toString("base64"),
    publicKey: pubDer.subarray(pubDer.length - 32).toString("base64"),
  };
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAccessPools(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const peers = await prisma.technicianWgPeer.findMany({
    where: user.role === "superadmin" ? undefined : { userId: user.id },
    include: { user: { select: { name: true, email: true } } },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ peers });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAccessPools(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const label = String(body?.label ?? "").trim();
  if (!label || label.length > 60) {
    return NextResponse.json(
      { error: "Label perangkat wajib diisi (maks. 60 karakter)." },
      { status: 400 }
    );
  }

  // Alokasi IP khusus perangkat teknisi: 10.200.0.201 - 10.200.0.250
  const usedRows = await prisma.technicianWgPeer.findMany({
    select: { wgIp: true },
  });
  const usedSet = new Set(usedRows.map((r) => r.wgIp));
  let assignedIp: string | null = null;
  for (let host = 201; host <= 250; host += 1) {
    const candidate = `10.200.0.${host}`;
    if (!usedSet.has(candidate)) {
      assignedIp = candidate;
      break;
    }
  }
  if (!assignedIp) {
    return NextResponse.json(
      { error: "Kuota IP perangkat teknisi (10.200.0.201–250) sudah penuh." },
      { status: 409 }
    );
  }

  const { privateKey, publicKey } = generateWireGuardKeyPair();
  const wgServerPub = process.env.WG_SERVER_PUBLIC_KEY?.trim() || "<WG_SERVER_PUBLIC_KEY>";
  const wgEndpoint = process.env.WG_SERVER_ENDPOINT?.trim() || "wg.fastkho.online:51820";
  const wgSubnet = process.env.WG_SUBNET_CIDR?.trim() || "10.200.0.0/24";

  const peer = await prisma.technicianWgPeer.create({
    data: {
      userId: user.id,
      label,
      wgIp: assignedIp,
      wgPublicKey: publicKey,
      isActive: true,
    },
    include: { user: { select: { name: true, email: true } } },
  });

  // Private key HANYA dikembalikan sekali dalam response ini, TIDAK pernah disimpan di DB
  const configText = `[Interface]
PrivateKey = ${privateKey}
Address = ${assignedIp}/32

[Peer]
PublicKey = ${wgServerPub}
Endpoint = ${wgEndpoint}
AllowedIPs = ${wgSubnet}
PersistentKeepalive = 25
`;

  await recordAuditLog({
    userId: user.id,
    action: "WG_TECH_PEER_CREATED",
    targetType: "TechnicianWgPeer",
    targetId: peer.id,
    metadata: { label, wgIp: assignedIp },
  });

  return NextResponse.json({ peer, configText }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAccessPools(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const peerId = req.nextUrl.searchParams.get("peerId")?.trim();
  if (!peerId) {
    return NextResponse.json({ error: "peerId wajib diisi." }, { status: 400 });
  }

  const existing = await prisma.technicianWgPeer.findUnique({ where: { id: peerId } });
  if (!existing) {
    return NextResponse.json({ error: "Perangkat tidak ditemukan." }, { status: 404 });
  }
  if (user.role !== "superadmin" && existing.userId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.technicianWgPeer.delete({ where: { id: peerId } });
  await recordAuditLog({
    userId: user.id,
    action: "WG_TECH_PEER_DELETED",
    targetType: "TechnicianWgPeer",
    targetId: peerId,
    metadata: { label: existing.label, wgIp: existing.wgIp },
  });

  return NextResponse.json({ ok: true });
}
