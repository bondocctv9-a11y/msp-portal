import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Terminal,
  Wrench,
  XCircle,
} from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildSppgWhereForUser, canAccessPools } from "@/lib/rbac";
import { getEffectiveHealthStatus } from "@/lib/telemetry";
import { CRITICAL_AREAS } from "@/lib/juknis";
import { AppShell } from "@/components/AppShell";
import { TelemetryCharts } from "@/components/TelemetryCharts";
import { SpeedtestButton } from "@/components/SpeedtestButton";

export default async function SppgDetailPage({
  params,
}: {
  params: Promise<{ sppgId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { sppgId } = await params;
  const rbacWhere = buildSppgWhereForUser(user);

  const sppg = await prisma.sppg.findFirst({
    where: { AND: [{ id: sppgId }, rbacWhere] },
    include: {
      tenant: true,
      snapshots: {
        orderBy: { recordedAt: "desc" },
        take: 20,
      },
      alerts: {
        orderBy: { createdAt: "desc" },
        take: 15,
      },
      areaChecks: {
        orderBy: { areaNumber: "asc" },
      },
    },
  });

  if (!sppg) notFound();

  const areaByNum = new Map(sppg.areaChecks.map((a) => [a.areaNumber, a]));
  const cameraGrid = CRITICAL_AREAS.map((area) => {
    const saved = areaByNum.get(area.areaNumber);
    return {
      areaNumber: area.areaNumber,
      areaName: area.name,
      cameraCode: saved?.cameraCode ?? area.defaultCam,
      localIp: saved?.localIp ?? null,
      isOnline: saved?.isOnline ?? null,
      lastCheckedAt: saved?.lastCheckedAt ?? null,
    };
  });
  const camOnlineCount = cameraGrid.filter((c) => c.isOnline === true).length;
  const camOfflineCount = cameraGrid.filter((c) => c.isOnline === false).length;

  const effectiveStatus = getEffectiveHealthStatus(sppg.healthStatus, sppg.lastSeenAt);

  const complianceChecks = [
    {
      label: "Tunnel VPN Tailscale (tailscale0)",
      ok: sppg.tailscaleOk,
      detail: sppg.tailscaleIp ?? "Interface belum aktif",
    },
    {
      label: "Remote Support WireGuard MSP (wg0)",
      ok: sppg.wgOk,
      detail: sppg.wgOk ? sppg.wgIp ?? "Aktif" : "Offline / belum aktif",
    },
    {
      label: "Koneksi Server BGN (argus-core-sipgn.bgn.go.id)",
      ok: sppg.sipgnReachable,
      detail: sppg.sipgnReachable ? `RTT ${sppg.rttMs ?? 0} ms` : "Tidak terjangkau",
    },
    {
      label: "Service Agen ONVIF (onvif-agent.service)",
      ok: sppg.onvifAgentOk,
      detail: sppg.onvifAgentOk ? "Active (running)" : "Inactive / Failed",
    },
    {
      label: "NVR/DVR RTSP Port 554",
      ok: sppg.nvrReachable,
      detail: sppg.nvrLocalIp
        ? `IP ${sppg.nvrLocalIp}${sppg.nvrRttMs !== null ? ` (${sppg.nvrRttMs.toFixed(1)} ms)` : ""}`
        : "IP lokal belum diisi",
    },
    {
      label: "Sinkronisasi Tanggal & Jam Mini PC (NTP)",
      ok: sppg.ntpSynced === true,
      detail:
        sppg.ntpSynced === true
          ? "Tersinkron otomatis"
          : sppg.ntpSynced === false
            ? "Belum tersinkron"
            : "Belum dilaporkan",
    },
    {
      label: `Kamera Area Kritis (Min. ${sppg.targetCameraCount} unit)`,
      ok: (sppg.cameraActiveCount ?? 0) >= sppg.targetCameraCount,
      detail: `${sppg.cameraActiveCount ?? 0}/${sppg.targetCameraCount} aktif`,
    },
    {
      label: "Retensi Rekaman NVR (Min. 30 hari)",
      ok: (sppg.nvrRetentionDays ?? 0) >= 30,
      detail:
        sppg.nvrRetentionDays !== null ? `${sppg.nvrRetentionDays} hari` : "Belum dilaporkan",
    },
    {
      label: "Internet Dedicated (Min. 50 Mbps 1:1)",
      ok: (sppg.speedDownMbps ?? 0) >= 50 && (sppg.speedUpMbps ?? 0) >= 50,
      detail:
        sppg.speedDownMbps !== null
          ? `Down ${sppg.speedDownMbps} / Up ${sppg.speedUpMbps} Mbps`
          : "Belum dilaporkan",
    },
  ];

  return (
    <AppShell user={user}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Link
              href="/fleet"
              className="p-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="text-xs font-mono text-[var(--text-muted)]">
                {sppg.code} • {sppg.cluster} • {sppg.tenant.name}
              </div>
              <h1 className="text-lg font-semibold leading-tight">{sppg.name}</h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              Status: {effectiveStatus}
            </span>
            {user.role !== "kppg" && (
              <Link
                href={`/tickets?sppgId=${encodeURIComponent(sppg.id)}`}
                className="px-2.5 py-1 rounded text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] inline-flex items-center gap-1"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Buat Tiket</span>
              </Link>
            )}
            <Link
              href={`/compliance?sppgId=${encodeURIComponent(sppg.id)}`}
              className="px-2.5 py-1 rounded text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] inline-flex items-center gap-1"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Logbook &amp; BAST</span>
            </Link>
            {canAccessPools(user.role) && (
              <Link
                href={`/provisioning?sppgId=${encodeURIComponent(sppg.id)}`}
                className="px-2.5 py-1 rounded text-xs font-medium bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-hover)] inline-flex items-center gap-1"
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Provisioning</span>
              </Link>
            )}
          </div>
        </div>

        {/* Kesehatan Hardware Mini PC & NVR Lokal */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
            <div className="text-[10px] text-[var(--text-muted)]">CPU Load (1m)</div>
            <div className="text-lg font-bold font-mono mt-0.5">
              {sppg.cpuLoad1m !== null ? sppg.cpuLoad1m.toFixed(2) : "-"}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
            <div className="text-[10px] text-[var(--text-muted)]">RAM Mini PC</div>
            <div
              className={`text-lg font-bold font-mono mt-0.5 ${
                (sppg.ramUsedPct ?? 0) >= 85 ? "text-rose-500" : ""
              }`}
            >
              {sppg.ramUsedPct !== null ? `${sppg.ramUsedPct}%` : "-"}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
            <div className="text-[10px] text-[var(--text-muted)]">Suhu CPU</div>
            <div
              className={`text-lg font-bold font-mono mt-0.5 ${
                (sppg.cpuTempC ?? 0) >= 80
                  ? "text-rose-500"
                  : (sppg.cpuTempC ?? 0) >= 70
                    ? "text-amber-500"
                    : ""
              }`}
            >
              {sppg.cpuTempC !== null ? `${sppg.cpuTempC.toFixed(1)}°C` : "-"}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
            <div className="text-[10px] text-[var(--text-muted)]">Disk Mini PC</div>
            <div
              className={`text-lg font-bold font-mono mt-0.5 ${
                (sppg.diskUsedPct ?? 0) >= 85 ? "text-rose-500" : ""
              }`}
            >
              {sppg.diskUsedPct !== null ? `${sppg.diskUsedPct}%` : "-"}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
            <div className="text-[10px] text-[var(--text-muted)]">Latency NVR Lokal</div>
            <div className="text-lg font-bold font-mono mt-0.5">
              {sppg.nvrRttMs !== null ? `${sppg.nvrRttMs.toFixed(1)} ms` : "-"}
            </div>
          </div>
        </div>

        {/* Grafik Historis Telemetri */}
        <TelemetryCharts
          targetCameraCount={sppg.targetCameraCount}
          points={[...sppg.snapshots].reverse().map((s) => ({
            label: s.recordedAt.toLocaleTimeString("id-ID", {
              hour: "2-digit",
              minute: "2-digit",
            }),
            rttMs: s.rttMs ?? 0,
            diskUsedPct: s.diskUsedPct ?? 0,
            cameraActiveCount: s.cameraActiveCount ?? 0,
          }))}
        />

        {/* Grid Status Per Kamera (10 Area Kritis) */}
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>Status Per Kamera — 10 Area Kritis (TCP Probe)</span>
            </h2>
            <div className="flex items-center gap-3 text-[11px] font-mono">
              <span className="text-emerald-600 dark:text-emerald-400">
                Online: {camOnlineCount}
              </span>
              <span className="text-rose-600 dark:text-rose-400">
                Offline: {camOfflineCount}
              </span>
              <span className="text-[var(--text-muted)]">
                Total: {cameraGrid.length}
              </span>
              {user.role !== "kppg" && (
                <Link
                  href={`/compliance?sppgId=${encodeURIComponent(sppg.id)}&tab=AREAS`}
                  className="px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:opacity-90 font-sans font-medium text-[var(--accent-primary)]"
                >
                  Atur IP Kamera
                </Link>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {cameraGrid.map((cam) => {
              const style =
                cam.isOnline === true
                  ? "border-emerald-500/40 bg-emerald-500/10"
                  : cam.isOnline === false
                    ? "border-rose-500/40 bg-rose-500/10"
                    : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50";
              const badge =
                cam.isOnline === true
                  ? "text-emerald-600 dark:text-emerald-400"
                  : cam.isOnline === false
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-[var(--text-muted)]";
              return (
                <div
                  key={cam.areaNumber}
                  className={`rounded-md border p-2.5 space-y-1 ${style}`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono font-bold">{cam.cameraCode}</span>
                    <span className={`font-semibold text-[10px] ${badge}`}>
                      {cam.isOnline === true
                        ? "ONLINE"
                        : cam.isOnline === false
                          ? "OFFLINE"
                          : "BELUM DICEK"}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-primary)] line-clamp-2 leading-snug">
                    {cam.areaNumber}. {cam.areaName}
                  </div>
                  <div className="text-[10px] font-mono text-[var(--text-muted)]">
                    {cam.localIp ?? "IP belum diset"}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Checklist Kepatuhan Juknis */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <h2 className="text-sm font-semibold">
              Kepatuhan Teknis (Kepka BGN 63573/2026)
            </h2>
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {complianceChecks.map((c) => {
                const isInternetRow = c.label.startsWith("Internet Dedicated");
                return (
                  <div key={c.label} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {c.ok ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                      )}
                      <span>{c.label}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">
                        {c.detail}
                      </span>
                      {isInternetRow && canAccessPools(user.role) && (
                        <SpeedtestButton
                          sppgId={sppg.id}
                          initialPending={Boolean(sppg.speedtestRequestedAt)}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Panduan CLI Troubleshooting Cepat (Panduan v4.3) */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <Terminal className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>Panduan Troubleshooting CLI Mini PC (v4.3)</span>
            </h2>
            <div className="space-y-2 text-[11px] font-mono bg-[var(--bg-canvas)] p-3 rounded border border-[var(--border-subtle)] overflow-x-auto">
              <div># 1. Verifikasi Tailscale & SIPGN</div>
              <div className="text-[var(--accent-primary)]">
                ip a | grep tailscale0 && ping -c 4 argus-core-sipgn.bgn.go.id
              </div>
              <div className="pt-1"># 2. Cek & Restart onvif-agent</div>
              <div className="text-[var(--accent-primary)]">
                sudo systemctl status onvif-agent
              </div>
              <div className="text-[var(--accent-primary)]">
                sudo journalctl -u onvif-agent -n 50 --no-pager
              </div>
              <div className="pt-1"># 3. Uji Agen Telemetri Manual</div>
              <div className="text-[var(--accent-primary)]">
                sudo /usr/local/bin/sppg-telemetry-agent.sh
              </div>
            </div>
          </div>
        </div>

        {/* Riwayat Snapshot Telemetri */}
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold">
            20 Riwayat Snapshot Telemetri Terakhir
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]">
                  <th className="py-2 px-3">Waktu</th>
                  <th className="py-2 px-3">Tailscale</th>
                  <th className="py-2 px-3">SIPGN (RTT)</th>
                  <th className="py-2 px-3">ONVIF</th>
                  <th className="py-2 px-3">NVR:554</th>
                  <th className="py-2 px-3">Kamera</th>
                  <th className="py-2 px-3">Disk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] font-mono text-[11px]">
                {sppg.snapshots.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 px-3">
                      {s.recordedAt.toLocaleString("id-ID")}
                    </td>
                    <td className="py-2 px-3">{s.tailscaleOk ? "OK" : "DOWN"}</td>
                    <td className="py-2 px-3">
                      {s.sipgnReachable ? `${s.rttMs ?? 0} ms` : "DOWN"}
                    </td>
                    <td className="py-2 px-3">{s.onvifAgentOk ? "ACTIVE" : "DOWN"}</td>
                    <td className="py-2 px-3">{s.nvrReachable ? "OPEN" : "CLOSED"}</td>
                    <td className="py-2 px-3">{s.cameraActiveCount ?? "-"}</td>
                    <td className="py-2 px-3">
                      {s.diskUsedPct !== null ? `${s.diskUsedPct}%` : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
