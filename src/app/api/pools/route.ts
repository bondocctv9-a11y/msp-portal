import { NextRequest, NextResponse } from "next/server";
import { PoolItemCategory } from "@prisma/client";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildPoolWhereForUser, canAccessPools, canManageMasterData } from "@/lib/rbac";

const VALID_CATEGORIES = new Set<PoolItemCategory>([
  "CAMERA",
  "NVR",
  "MINI_PC",
  "PSU_ADAPTOR",
  "POE_SWITCH",
  "CABLE_ACCESSORY",
]);

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAccessPools(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const pools = await prisma.poolItem.findMany({
    where: buildPoolWhereForUser(user),
    include: {
      loans: {
        where: { returnedAt: null },
        include: {
          ticket: {
            select: {
              id: true,
              code: true,
              sppg: { select: { code: true, name: true } },
            },
          },
        },
      },
    },
    orderBy: [{ cluster: "asc" }, { category: "asc" }, { code: "asc" }],
  });

  return NextResponse.json({ pools });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageMasterData(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const code = String(body?.code ?? "").trim().toUpperCase();
  const name = String(body?.name ?? "").trim();
  const category = String(body?.category ?? "CAMERA") as PoolItemCategory;
  const cluster = String(body?.cluster ?? "").trim();
  const totalQty = Number(body?.totalQty ?? 0);
  const notes = body?.notes ? String(body.notes).trim() : null;

  if (!code || !name || !cluster || !VALID_CATEGORIES.has(category) || totalQty < 0) {
    return NextResponse.json(
      { error: "Data spare-part pool tidak valid." },
      { status: 400 }
    );
  }

  const item = await prisma.poolItem.create({
    data: {
      code,
      name,
      category,
      cluster,
      totalQty,
      availableQty: totalQty,
      notes,
    },
  });

  await recordAuditLog({
    userId: user.id,
    action: "POOL_ITEM_CREATED",
    targetType: "PoolItem",
    targetId: item.id,
    metadata: { code, cluster, totalQty },
  });

  return NextResponse.json({ item }, { status: 201 });
}
