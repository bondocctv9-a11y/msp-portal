import {
  PrismaClient,
  Role,
  HealthStatus,
  AlertSeverity,
  AlertCategory,
  PoolItemCategory,
  TicketPriority,
  TicketStatus,
  LogbookFrequency,
  LogbookStatus,
} from "@prisma/client";
import { hashPassword, hashToken } from "../src/lib/crypto";
import { CRITICAL_AREAS } from "../src/lib/juknis";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database msp_portal...");

  const t1 = await prisma.tenant.upsert({
    where: { code: "TNT-NUSANTARA" },
    update: {},
    create: {
      code: "TNT-NUSANTARA",
      name: "Yayasan Gizi Nusantara",
      picName: "Hendra Wijaya",
      picPhone: "081288001122",
    },
  });

  const t2 = await prisma.tenant.upsert({
    where: { code: "TNT-MANDIRI" },
    update: {},
    create: {
      code: "TNT-MANDIRI",
      name: "Yayasan Pangan Mandiri Jabar",
      picName: "Siti Rahma",
      picPhone: "081399002233",
    },
  });

  const demoPasswordHash = hashPassword("MspSppg2026!");

  await prisma.user.upsert({
    where: { email: "superadmin@msp-sppg.local" },
    update: {},
    create: {
      email: "superadmin@msp-sppg.local",
      name: "Admin Pusat MSP",
      passwordHash: demoPasswordHash,
      role: Role.superadmin,
    },
  });

  await prisma.user.upsert({
    where: { email: "teknisi.jkt@msp-sppg.local" },
    update: {},
    create: {
      email: "teknisi.jkt@msp-sppg.local",
      name: "Budi Santoso (Teknisi Jabodetabek)",
      passwordHash: demoPasswordHash,
      role: Role.teknisi,
      assignedClusters: ["Jabodetabek"],
    },
  });

  await prisma.user.upsert({
    where: { email: "yayasan@nusantara.local" },
    update: {},
    create: {
      email: "yayasan@nusantara.local",
      name: "Kepala Yayasan Nusantara",
      passwordHash: demoPasswordHash,
      role: Role.admin_sppg,
      tenantId: t1.id,
    },
  });

  await prisma.user.upsert({
    where: { email: "pengawas@kppg.bgn.local" },
    update: {},
    create: {
      email: "pengawas@kppg.bgn.local",
      name: "Tim Pengawas KPPG",
      passwordHash: demoPasswordHash,
      role: Role.kppg,
    },
  });

  const now = new Date();
  const twoMinAgo = new Date(now.getTime() - 2 * 60 * 1000);
  const twentyMinAgo = new Date(now.getTime() - 20 * 60 * 1000);

  const sppgSeeds = [
    {
      code: "SPPG-JKT-001",
      name: "SPPG Kebon Sirih",
      tenantId: t1.id,
      cluster: "Jabodetabek",
      address: "Jl. Kebon Sirih No. 12, Jakarta Pusat",
      nvrLocalIp: "192.168.1.100",
      targetCameraCount: 10,
      apiTokenHash: hashToken("token-sppg-jkt-001"),
      healthStatus: HealthStatus.ONLINE,
      lastSeenAt: twoMinAgo,
      tailscaleOk: true,
      tailscaleIp: "10.128.14.21",
      sipgnReachable: true,
      rttMs: 18.4,
      onvifAgentOk: true,
      nvrReachable: true,
      diskUsedPct: 28,
      uptimeSec: 604800,
      kernelVersion: "6.8.0-45-generic",
      cameraActiveCount: 10,
      nvrRetentionDays: 34,
      speedDownMbps: 62.5,
      speedUpMbps: 58.2,
    },
    {
      code: "SPPG-BKS-002",
      name: "SPPG Bekasi Timur",
      tenantId: t1.id,
      cluster: "Jabodetabek",
      address: "Jl. Cut Meutia No. 88, Bekasi Timur",
      nvrLocalIp: "192.168.1.105",
      targetCameraCount: 12,
      apiTokenHash: hashToken("token-sppg-bks-002"),
      healthStatus: HealthStatus.DEGRADED,
      lastSeenAt: twoMinAgo,
      tailscaleOk: true,
      tailscaleIp: "10.128.14.35",
      sipgnReachable: true,
      rttMs: 42.1,
      onvifAgentOk: false,
      nvrReachable: true,
      diskUsedPct: 45,
      uptimeSec: 172800,
      kernelVersion: "6.8.0-45-generic",
      cameraActiveCount: 9,
      nvrRetentionDays: 28,
      speedDownMbps: 52.0,
      speedUpMbps: 44.5,
    },
    {
      code: "SPPG-BDG-003",
      name: "SPPG Coblong Bandung",
      tenantId: t2.id,
      cluster: "Jawa Barat",
      address: "Jl. Ir. H. Juanda No. 210, Bandung",
      nvrLocalIp: "192.168.10.50",
      targetCameraCount: 10,
      apiTokenHash: hashToken("token-sppg-bdg-003"),
      healthStatus: HealthStatus.ONLINE,
      lastSeenAt: twoMinAgo,
      tailscaleOk: true,
      tailscaleIp: "10.128.22.11",
      sipgnReachable: true,
      rttMs: 24.8,
      onvifAgentOk: true,
      nvrReachable: true,
      diskUsedPct: 31,
      uptimeSec: 432000,
      kernelVersion: "6.8.0-48-generic",
      cameraActiveCount: 11,
      nvrRetentionDays: 32,
      speedDownMbps: 75.0,
      speedUpMbps: 71.4,
    },
    {
      code: "SPPG-BGR-004",
      name: "SPPG Cibinong Bogor",
      tenantId: t2.id,
      cluster: "Jabodetabek",
      address: "Jl. Raya Tegar Beriman No. 5, Cibinong",
      nvrLocalIp: "192.168.1.200",
      targetCameraCount: 10,
      apiTokenHash: hashToken("token-sppg-bgr-004"),
      healthStatus: HealthStatus.OFFLINE,
      lastSeenAt: twentyMinAgo,
      tailscaleOk: false,
      tailscaleIp: null,
      sipgnReachable: false,
      rttMs: 0,
      onvifAgentOk: false,
      nvrReachable: false,
      diskUsedPct: 62,
      uptimeSec: 1200,
      kernelVersion: "6.8.0-45-generic",
      cameraActiveCount: 0,
      nvrRetentionDays: 30,
      speedDownMbps: 0,
      speedUpMbps: 0,
    },
  ];

  for (const item of sppgSeeds) {
    const sppg = await prisma.sppg.upsert({
      where: { code: item.code },
      update: {},
      create: item,
    });

    const snapshotCount = await prisma.telemetrySnapshot.count({ where: { sppgId: sppg.id } });
    if (snapshotCount === 0) {
      await prisma.telemetrySnapshot.createMany({
        data: [
          {
            sppgId: sppg.id,
            recordedAt: new Date(now.getTime() - 10 * 60 * 1000),
            tailscaleOk: item.tailscaleOk,
            tailscaleIp: item.tailscaleIp,
            sipgnReachable: item.sipgnReachable,
            rttMs: item.rttMs,
            onvifAgentOk: item.onvifAgentOk,
            nvrReachable: item.nvrReachable,
            diskUsedPct: item.diskUsedPct,
            uptimeSec: (item.uptimeSec ?? 600) - 600,
            cameraActiveCount: item.cameraActiveCount,
            nvrRetentionDays: item.nvrRetentionDays,
            speedDownMbps: item.speedDownMbps,
            speedUpMbps: item.speedUpMbps,
            rawPayload: { seeded: true },
          },
          {
            sppgId: sppg.id,
            recordedAt: item.lastSeenAt ?? now,
            tailscaleOk: item.tailscaleOk,
            tailscaleIp: item.tailscaleIp,
            sipgnReachable: item.sipgnReachable,
            rttMs: item.rttMs,
            onvifAgentOk: item.onvifAgentOk,
            nvrReachable: item.nvrReachable,
            diskUsedPct: item.diskUsedPct,
            uptimeSec: item.uptimeSec,
            cameraActiveCount: item.cameraActiveCount,
            nvrRetentionDays: item.nvrRetentionDays,
            speedDownMbps: item.speedDownMbps,
            speedUpMbps: item.speedUpMbps,
            rawPayload: { seeded: true },
          },
        ],
      });
    }

    if (item.code === "SPPG-BKS-002") {
      const alertCount = await prisma.fleetAlert.count({ where: { sppgId: sppg.id, isResolved: false } });
      if (alertCount === 0) {
        await prisma.fleetAlert.createMany({
          data: [
            {
              sppgId: sppg.id,
              severity: AlertSeverity.CRITICAL,
              category: AlertCategory.ONVIF_DOWN,
              message: "Service onvif-agent tidak aktif di Mini PC SPPG Bekasi Timur.",
            },
            {
              sppgId: sppg.id,
              severity: AlertSeverity.WARNING,
              category: AlertCategory.CAMERA_BELOW_MIN,
              message: "Kamera aktif 9/10 unit (kurang dari standar minimum 10 area kritis).",
            },
          ],
        });
      }
    }

    if (item.code === "SPPG-BGR-004") {
      const alertCount = await prisma.fleetAlert.count({ where: { sppgId: sppg.id, isResolved: false } });
      if (alertCount === 0) {
        await prisma.fleetAlert.create({
          data: {
            sppgId: sppg.id,
            severity: AlertSeverity.CRITICAL,
            category: AlertCategory.HEARTBEAT_LOST,
            message: "Mini PC tidak mengirim heartbeat selama > 15 menit.",
          },
        });
      }
    }
  }

  // Seed Spare-Part Pool (Internal MSP)
  const poolSeeds = [
    {
      code: "POOL-JKT-CAM-01",
      name: "Kamera IP 3MP PoE IP67 (Cadangan)",
      category: PoolItemCategory.CAMERA,
      cluster: "Jabodetabek",
      totalQty: 5,
      availableQty: 5,
    },
    {
      code: "POOL-JKT-MPC-01",
      name: "Mini PC Gateway Ubuntu (Pre-imaged)",
      category: PoolItemCategory.MINI_PC,
      cluster: "Jabodetabek",
      totalQty: 2,
      availableQty: 2,
    },
    {
      code: "POOL-JKT-NVR-01",
      name: "NVR 16-Channel 2TB HDD (Loaner)",
      category: PoolItemCategory.NVR,
      cluster: "Jabodetabek",
      totalQty: 2,
      availableQty: 2,
    },
    {
      code: "POOL-BDG-CAM-01",
      name: "Kamera IP 3MP PoE IP67 (Cadangan)",
      category: PoolItemCategory.CAMERA,
      cluster: "Jawa Barat",
      totalQty: 4,
      availableQty: 4,
    },
  ];

  for (const p of poolSeeds) {
    await prisma.poolItem.upsert({
      where: { code: p.code },
      update: {},
      create: p,
    });
  }

  // Seed 1 sample ticket on SPPG-BKS-002
  const bks = await prisma.sppg.findUnique({ where: { code: "SPPG-BKS-002" } });
  if (bks) {
    await prisma.ticket.upsert({
      where: { code: "TKT-2026-0001" },
      update: {},
      create: {
        code: "TKT-2026-0001",
        sppgId: bks.id,
        title: "[ONVIF_DOWN] Service onvif-agent berhenti di Bekasi Timur",
        description: "Hasil telemetri menunjukkan onvif-agent tidak aktif dan 1 kamera tidak terbaca.",
        priority: TicketPriority.CRITICAL,
        status: TicketStatus.OPEN,
        slaDueAt: new Date(Date.now() + 36 * 60 * 60 * 1000),
      },
    });
  }

  // Seed 10 Area Kritis & Logbook sample on SPPG-JKT-001
  const jkt = await prisma.sppg.findUnique({ where: { code: "SPPG-JKT-001" } });
  if (jkt) {
    for (const area of CRITICAL_AREAS) {
      await prisma.areaChecklist.upsert({
        where: { sppgId_areaNumber: { sppgId: jkt.id, areaNumber: area.areaNumber } },
        update: {
          localIp: `192.168.1.${10 + area.areaNumber}`,
          isOnline: area.areaNumber !== 6,
          lastCheckedAt: new Date(),
        },
        create: {
          sppgId: jkt.id,
          areaNumber: area.areaNumber,
          areaName: area.name,
          cameraCode: area.defaultCam,
          localIp: `192.168.1.${10 + area.areaNumber}`,
          isOnline: area.areaNumber !== 6,
          lastCheckedAt: new Date(),
          isCovered: true,
          notes: "Terpantau jelas tanpa blind spot.",
        },
      });
    }

    const lbCount = await prisma.logbookEntry.count({ where: { sppgId: jkt.id } });
    if (lbCount === 0) {
      await prisma.logbookEntry.create({
        data: {
          sppgId: jkt.id,
          frequency: LogbookFrequency.HARIAN,
          status: LogbookStatus.PATUH,
          notes: "Seluruh 10 kamera aktif, perekaman berjalan normal, koneksi SIPGN stabil.",
        },
      });
    }
  }

  console.log("Seed selesai! Akun demo (password: MspSppg2026!):");
  console.log("- superadmin@msp-sppg.local");
  console.log("- teknisi.jkt@msp-sppg.local");
  console.log("- yayasan@nusantara.local");
  console.log("- pengawas@kppg.bgn.local");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
