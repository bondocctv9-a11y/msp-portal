import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashToken } from "@/lib/crypto";
import { evaluateTelemetry, syncFleetAlerts } from "@/lib/telemetry";
import { checkRateLimit } from "@/lib/rate-limit";
import { CRITICAL_AREAS } from "@/lib/juknis";

export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get("x-sppg-token")?.trim();
    if (!token) {
      return NextResponse.json(
        { error: "Missing X-SPPG-Token header" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const sppgCode = String(body?.sppgId ?? "").trim();
    const tel = body?.telemetry;

    if (!sppgCode || !tel || typeof tel !== "object") {
      return NextResponse.json(
        { error: "Payload tidak valid: sppgId dan telemetry wajib ada." },
        { status: 400 }
      );
    }

    const rl = checkRateLimit(`tel:${sppgCode}`, 30, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Rate limit telemetry terlampaui." },
        { status: 429 }
      );
    }

    const sppg = await prisma.sppg.findUnique({ where: { code: sppgCode } });
    if (!sppg) {
      return NextResponse.json(
        { error: `SPPG ${sppgCode} tidak terdaftar.` },
        { status: 404 }
      );
    }

    if (sppg.apiTokenHash !== hashToken(token)) {
      return NextResponse.json({ error: "Token SPPG tidak valid." }, { status: 403 });
    }

    const tailscaleOk = Boolean(tel.tailscaleOk);
    const tailscaleIp = tel.tailscaleIp ? String(tel.tailscaleIp) : null;
    const wgOk = typeof tel.wgOk === "boolean" ? tel.wgOk : sppg.wgOk;
    const wgIp = tel.wgIp ? String(tel.wgIp) : sppg.wgIp;
    const sipgnReachable = Boolean(tel.sipgnReachable);
    const rttMs = typeof tel.rttMs === "number" ? tel.rttMs : Number(tel.rttMs ?? 0);
    const onvifAgentOk = Boolean(tel.onvifAgentOk);
    const nvrReachable = Boolean(tel.nvrReachable);
    const diskUsedPct =
      tel.diskUsedPct !== undefined ? Number(tel.diskUsedPct) : null;
    const ramUsedPct =
      typeof tel.ramUsedPct === "number" ? Math.round(tel.ramUsedPct) : sppg.ramUsedPct;
    const cpuLoad1m =
      typeof tel.cpuLoad1m === "number" ? tel.cpuLoad1m : sppg.cpuLoad1m;
    const cpuTempC =
      typeof tel.cpuTempC === "number" ? tel.cpuTempC : sppg.cpuTempC;
    const ntpSynced =
      typeof tel.ntpSynced === "boolean" ? tel.ntpSynced : sppg.ntpSynced;
    const nvrRttMs =
      typeof tel.nvrRttMs === "number" ? tel.nvrRttMs : sppg.nvrRttMs;
    const uptimeSec = tel.uptimeSec !== undefined ? Number(tel.uptimeSec) : null;
    const kernelVersion = tel.kernel ? String(tel.kernel) : null;

    // Field opsional v2 (kepatuhan kamera, retensi NVR, speedtest 50 Mbps, per-camera probe)
    const rawCameras = Array.isArray(tel.cameras) ? tel.cameras : [];
    const parsedCameras = rawCameras
      .filter((c: unknown): c is Record<string, unknown> => Boolean(c && typeof c === "object"))
      .map((c: Record<string, unknown>) => ({
        code: String(c.code ?? "").trim().toUpperCase(),
        ip: c.ip ? String(c.ip).trim() : null,
        reachable: Boolean(c.reachable),
      }))
      .filter((c: { code: string }) => c.code.length > 0);

    const cameraActiveCount =
      typeof tel.cameraActiveCount === "number"
        ? tel.cameraActiveCount
        : parsedCameras.length > 0
          ? parsedCameras.filter((c: { reachable: boolean }) => c.reachable).length
          : sppg.cameraActiveCount;
    const nvrRetentionDays =
      typeof tel.nvrRetentionDays === "number" ? tel.nvrRetentionDays : sppg.nvrRetentionDays;
    const speedDownMbps =
      typeof tel.speedDownMbps === "number" ? tel.speedDownMbps : sppg.speedDownMbps;
    const speedUpMbps =
      typeof tel.speedUpMbps === "number" ? tel.speedUpMbps : sppg.speedUpMbps;
    const speedtestRun = Boolean(tel.speedtestRun);

    const existingAreasForAlert =
      parsedCameras.length > 0
        ? await prisma.areaChecklist.findMany({ where: { sppgId: sppg.id } })
        : [];
    const areaByCamCodeForAlert = new Map(
      existingAreasForAlert.map((a) => [a.cameraCode.toUpperCase(), a])
    );
    const offlineCameras = parsedCameras
      .filter((c: { reachable: boolean }) => !c.reachable)
      .map((c: { code: string }) => {
        const saved = areaByCamCodeForAlert.get(c.code);
        const ref = CRITICAL_AREAS.find((a) => a.defaultCam === c.code);
        return {
          code: c.code,
          areaName: saved?.areaName ?? ref?.name,
        };
      });

    const evaluation = evaluateTelemetry({
      tailscaleOk,
      tailscaleIp,
      sipgnReachable,
      rttMs,
      onvifAgentOk,
      nvrReachable,
      diskUsedPct,
      uptimeSec,
      cameraActiveCount,
      nvrRetentionDays,
      speedDownMbps,
      speedUpMbps,
      targetCameraCount: sppg.targetCameraCount,
      offlineCameras,
    });

    const now = new Date();
    const intervalMin = Math.max(1, Number(process.env.SNAPSHOT_INTERVAL_MINUTES ?? 5));
    const statusChanged = evaluation.healthStatus !== sppg.healthStatus;

    let shouldSaveSnapshot = statusChanged || speedtestRun;
    if (!shouldSaveSnapshot) {
      const latestSnapshot = await prisma.telemetrySnapshot.findFirst({
        where: { sppgId: sppg.id },
        orderBy: { recordedAt: "desc" },
        select: { recordedAt: true },
      });
      if (!latestSnapshot || now.getTime() - latestSnapshot.recordedAt.getTime() >= intervalMin * 60_000) {
        shouldSaveSnapshot = true;
      }
    }

    await prisma.sppg.update({
      where: { id: sppg.id },
      data: {
        healthStatus: evaluation.healthStatus,
        lastSeenAt: now,
        tailscaleOk,
        tailscaleIp,
        wgOk,
        wgIp,
        sipgnReachable,
        rttMs,
        onvifAgentOk,
        nvrReachable,
        diskUsedPct,
        ramUsedPct,
        cpuLoad1m,
        cpuTempC,
        ntpSynced,
        nvrRttMs,
        uptimeSec,
        kernelVersion,
        cameraActiveCount,
        nvrRetentionDays,
        speedDownMbps,
        speedUpMbps,
        ...(speedtestRun ? { speedtestRequestedAt: null } : {}),
      },
    });

    if (shouldSaveSnapshot) {
      await prisma.telemetrySnapshot.create({
        data: {
          sppgId: sppg.id,
          recordedAt: now,
          tailscaleOk,
          tailscaleIp,
          sipgnReachable,
          rttMs,
          onvifAgentOk,
          nvrReachable,
          diskUsedPct,
          ramUsedPct,
          cpuLoad1m,
          cpuTempC,
          ntpSynced,
          nvrRttMs,
          uptimeSec,
          cameraActiveCount,
          nvrRetentionDays,
          speedDownMbps,
          speedUpMbps,
          rawPayload: body,
        },
      });
    }

    await syncFleetAlerts(sppg.id, evaluation.issues);

    // Update status per kamera di AreaChecklist (Zero-Video-Access: TCP probe only)
    if (parsedCameras.length > 0) {
      const existingAreas = await prisma.areaChecklist.findMany({
        where: { sppgId: sppg.id },
      });
      const byCamCode = new Map(existingAreas.map((a) => [a.cameraCode.toUpperCase(), a]));

      for (const cam of parsedCameras) {
        const existing = byCamCode.get(cam.code);
        if (existing) {
          await prisma.areaChecklist.update({
            where: { id: existing.id },
            data: {
              localIp: cam.ip ?? existing.localIp,
              isOnline: cam.reachable,
              lastCheckedAt: now,
            },
          });
        } else {
          const ref = CRITICAL_AREAS.find((a) => a.defaultCam === cam.code);
          if (ref) {
            await prisma.areaChecklist.upsert({
              where: { sppgId_areaNumber: { sppgId: sppg.id, areaNumber: ref.areaNumber } },
              update: {
                cameraCode: cam.code,
                localIp: cam.ip,
                isOnline: cam.reachable,
                lastCheckedAt: now,
              },
              create: {
                sppgId: sppg.id,
                areaNumber: ref.areaNumber,
                areaName: ref.name,
                cameraCode: cam.code,
                localIp: cam.ip,
                isOnline: cam.reachable,
                lastCheckedAt: now,
                isCovered: cam.reachable,
              },
            });
          }
        }
      }
    }

    return NextResponse.json({
      ok: true,
      sppgCode: sppg.code,
      healthStatus: evaluation.healthStatus,
      openIssues: evaluation.issues.length,
      camerasUpdated: parsedCameras.length,
      snapshotSaved: shouldSaveSnapshot,
      runSpeedtest: speedtestRun ? false : Boolean(sppg.speedtestRequestedAt),
    });
  } catch (error) {
    console.error("Telemetry ingestion error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
