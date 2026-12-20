"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  HardDrive,
  Pause,
  Play,
  RefreshCw,
  Search,
  ServerCrash,
  Wifi,
  XCircle,
} from "lucide-react";

export interface FleetItem {
  id: string;
  code: string;
  name: string;
  cluster: string;
  address: string | null;
  nvrLocalIp: string | null;
  targetCameraCount: number;
  effectiveStatus: "ONLINE" | "DEGRADED" | "OFFLINE" | "PENDING";
  lastSeenAt: string | null;
  goLiveAt: string | null;
  tailscaleOk: boolean;
  tailscaleIp: string | null;
  sipgnReachable: boolean;
  rttMs: number | null;
  onvifAgentOk: boolean;
  nvrReachable: boolean;
  diskUsedPct: number | null;
  uptimeSec: number | null;
  kernelVersion: string | null;
  cameraActiveCount: number | null;
  nvrRetentionDays: number | null;
  speedDownMbps: number | null;
  speedUpMbps: number | null;
  tenant: {
    id: string;
    code: string;
    name: string;
  };
  alerts: Array<{
    id: string;
    severity: "CRITICAL" | "WARNING";
    category: string;
    message: string;
    createdAt: string;
  }>;
}

function StatusBadge({ status }: { status: FleetItem["effectiveStatus"] }) {
  const styles: Record<FleetItem["effectiveStatus"], string> = {
    ONLINE: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
    DEGRADED: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
    OFFLINE: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
    PENDING: "bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${styles[status]}`}
    >
      {status}
    </span>
  );
}

function BoolPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] ${
        ok ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
      }`}
    >
      {ok ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
      <span>{label}</span>
    </span>
  );
}

function formatRelative(iso: string | null) {
  if (!iso) return "Belum ada heartbeat";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec} dtk lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  return `${Math.floor(diffHour / 24)} hari lalu`;
}

function formatUptime(sec: number | null) {
  if (sec === null || sec === undefined) return "-";
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  if (days > 0) return `${days}h ${hours}j`;
  const mins = Math.floor((sec % 3600) / 60);
  return `${hours}j ${mins}m`;
}

export function FleetDashboard({ initialFleet }: { initialFleet: FleetItem[] }) {
  const [fleet, setFleet] = useState<FleetItem[]>(initialFleet);
  const [selectedId, setSelectedId] = useState<string>(initialFleet[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const [clusterFilter, setClusterFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [goLiveFilter, setGoLiveFilter] = useState("ALL");
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  useEffect(() => {
    setLastUpdated(new Date().toLocaleTimeString("id-ID"));
  }, []);

  const clusters = useMemo(
    () => Array.from(new Set(fleet.map((f) => f.cluster))).sort(),
    [fleet]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fleet.filter((item) => {
      if (clusterFilter !== "ALL" && item.cluster !== clusterFilter) return false;
      if (statusFilter !== "ALL" && item.effectiveStatus !== statusFilter) return false;
      if (goLiveFilter === "GO_LIVE" && !item.goLiveAt) return false;
      if (goLiveFilter === "ONBOARDING" && item.goLiveAt) return false;
      if (
        q &&
        !item.code.toLowerCase().includes(q) &&
        !item.name.toLowerCase().includes(q) &&
        !item.tenant.name.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [fleet, search, clusterFilter, statusFilter, goLiveFilter]);

  const selected = useMemo(
    () => filtered.find((f) => f.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId]
  );

  const kpis = useMemo(() => {
    const total = fleet.length;
    const online = fleet.filter((f) => f.effectiveStatus === "ONLINE").length;
    const degraded = fleet.filter((f) => f.effectiveStatus === "DEGRADED").length;
    const offline = fleet.filter((f) => f.effectiveStatus === "OFFLINE").length;
    return { total, online, degraded, offline };
  }, [fleet]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/fleet");
      if (res.ok) {
        const data = await res.json();
        setFleet(data.fleet);
        setLastUpdated(new Date().toLocaleTimeString("id-ID"));
      }
    } catch {
      // Abaikan gangguan jaringan sementara saat auto-refresh 30 detik
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      void handleRefresh();
    }, 30_000);
    return () => clearInterval(timer);
  }, [autoRefresh, handleRefresh]);

  return (
    <div className="space-y-4">
      {/* Page Title & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold leading-tight">
            Monitoring Armada & Telemetri Mini PC
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Pemantauan real-time status Tailscale, SIPGN, onvif-agent, NVR RTSP, kamera kritis, dan retensi.
            {lastUpdated ? ` • Diperbarui: ${lastUpdated}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className="px-2.5 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium flex items-center gap-1.5 hover:bg-[var(--bg-subtle)] cursor-pointer"
            title="Auto-refresh setiap 30 detik"
          >
            {autoRefresh ? (
              <>
                <Pause className="w-3.5 h-3.5 text-emerald-500" />
                <span>Auto 30s</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 text-amber-500" />
                <span>Dijeda</span>
              </>
            )}
          </button>
          <a
            href="/api/fleet/export"
            className="px-2.5 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium flex items-center gap-1.5 hover:bg-[var(--bg-subtle)]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor CSV</span>
          </a>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className="px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium flex items-center gap-1.5 hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>

      {/* Tier 1: KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="text-[11px] text-[var(--text-muted)] flex items-center justify-between">
            <span>Total Unit SPPG</span>
            <Activity className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          </div>
          <div className="text-2xl font-bold mt-1">{kpis.total}</div>
        </div>
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="text-[11px] text-[var(--text-muted)] flex items-center justify-between">
            <span>Online & Patuh</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {kpis.online}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="text-[11px] text-[var(--text-muted)] flex items-center justify-between">
            <span>Degraded / Peringatan</span>
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
            {kpis.degraded}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="text-[11px] text-[var(--text-muted)] flex items-center justify-between">
            <span>Offline / Kritis</span>
            <ServerCrash className="w-3.5 h-3.5 text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">
            {kpis.offline}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode SPPG, nama lokasi, atau yayasan..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]"
          />
        </div>
        <select
          value={clusterFilter}
          onChange={(e) => setClusterFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
        >
          <option value="ALL">Semua Klaster</option>
          {clusters.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
        >
          <option value="ALL">Semua Status</option>
          <option value="ONLINE">ONLINE</option>
          <option value="DEGRADED">DEGRADED</option>
          <option value="OFFLINE">OFFLINE</option>
          <option value="PENDING">PENDING</option>
        </select>
        <select
          value={goLiveFilter}
          onChange={(e) => setGoLiveFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
        >
          <option value="ALL">Semua Tahap</option>
          <option value="GO_LIVE">Resmi Go-Live</option>
          <option value="ONBOARDING">Onboarding</option>
        </select>
      </div>

      {/* Tier 2 + Tier 3: Compact 5-Column Table + Docked Detail Panel (310px) */}
      <div className="flex flex-col xl:flex-row gap-4 items-start">
        <div className="flex-1 min-w-0 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] font-semibold text-[var(--text-secondary)]">
                <th className="py-2.5 px-3">Unit SPPG & Klaster</th>
                <th className="py-2.5 px-3">Status & Heartbeat</th>
                <th className="py-2.5 px-3">Tailscale & SIPGN</th>
                <th className="py-2.5 px-3">ONVIF / NVR / Kamera</th>
                <th className="py-2.5 px-3">Retensi & Disk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[var(--text-muted)]">
                    Tidak ada unit SPPG yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const isSelected = selected?.id === item.id;
                  return (
                    <tr
                      key={item.id}
                      onClick={() => setSelectedId(item.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-[var(--accent-primary)]/10"
                          : "hover:bg-[var(--bg-subtle)]/60"
                      }`}
                    >
                      <td className="py-2.5 px-3 align-top">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {item.name}
                        </div>
                        <div className="text-[11px] font-mono text-[var(--text-muted)]">
                          {item.code} • {item.cluster}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] truncate max-w-[200px]">
                          {item.tenant.name}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 align-top space-y-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <StatusBadge status={item.effectiveStatus} />
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              item.goLiveAt
                                ? "bg-sky-500/15 text-sky-600 dark:text-sky-400"
                                : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            {item.goLiveAt ? "GO-LIVE" : "ONBOARDING"}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {formatRelative(item.lastSeenAt)}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 align-top space-y-0.5">
                        <div>
                          <BoolPill
                            ok={item.tailscaleOk}
                            label={item.tailscaleIp ?? "Tailscale"}
                          />
                        </div>
                        <div>
                          <BoolPill
                            ok={item.sipgnReachable}
                            label={
                              item.sipgnReachable && item.rttMs
                                ? `SIPGN (${item.rttMs.toFixed(1)} ms)`
                                : "SIPGN"
                            }
                          />
                        </div>
                      </td>

                      <td className="py-2.5 px-3 align-top space-y-0.5">
                        <div className="flex items-center gap-2">
                          <BoolPill ok={item.onvifAgentOk} label="onvif" />
                          <BoolPill ok={item.nvrReachable} label="NVR:554" />
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          Kamera:{" "}
                          <span
                            className={`font-semibold ${
                              (item.cameraActiveCount ?? 0) >= item.targetCameraCount
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            {item.cameraActiveCount ?? "-"}/{item.targetCameraCount}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 align-top space-y-0.5">
                        <div className="text-[11px]">
                          Retensi:{" "}
                          <span
                            className={`font-semibold ${
                              (item.nvrRetentionDays ?? 0) >= 30
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            {item.nvrRetentionDays !== null
                              ? `${item.nvrRetentionDays} hr`
                              : "-"}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          Disk: {item.diskUsedPct !== null ? `${item.diskUsedPct}%` : "-"}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Tier 3: Docked Detail Panel (310px) */}
        <aside className="w-full xl:w-[310px] shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-3">
          {!selected ? (
            <div className="text-xs text-[var(--text-muted)] py-6 text-center">
              Pilih unit SPPG untuk melihat detail telemetri.
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <div>
                  <div className="text-xs font-mono text-[var(--text-muted)]">
                    {selected.code}
                  </div>
                  <h2 className="text-sm font-semibold leading-snug">{selected.name}</h2>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    {selected.tenant.name}
                  </div>
                </div>
                <StatusBadge status={selected.effectiveStatus} />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2 rounded bg-[var(--bg-subtle)]">
                  <div className="text-[10px] text-[var(--text-muted)] flex items-center gap-1">
                    <Wifi className="w-3 h-3" /> Speed Internet
                  </div>
                  <div className="font-semibold mt-0.5">
                    {selected.speedDownMbps !== null && selected.speedUpMbps !== null
                      ? `${selected.speedDownMbps}/${selected.speedUpMbps} Mbps`
                      : "Belum diuji"}
                  </div>
                </div>
                <div className="p-2 rounded bg-[var(--bg-subtle)]">
                  <div className="text-[10px] text-[var(--text-muted)] flex items-center gap-1">
                    <HardDrive className="w-3 h-3" /> Uptime Mini PC
                  </div>
                  <div className="font-semibold mt-0.5">
                    {formatUptime(selected.uptimeSec)}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  Info Perangkat
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--text-muted)]">NVR Lokal</span>
                  <span className="font-mono">{selected.nvrLocalIp ?? "-"}</span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--text-muted)]">Tailscale IP</span>
                  <span className="font-mono">{selected.tailscaleIp ?? "-"}</span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--text-muted)]">Kernel OS</span>
                  <span className="font-mono">{selected.kernelVersion ?? "-"}</span>
                </div>
              </div>

              {selected.alerts.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-[var(--border-subtle)]">
                  <div className="text-[11px] font-semibold text-rose-500 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Peringatan Aktif ({selected.alerts.length})</span>
                  </div>
                  <div className="space-y-1.5">
                    {selected.alerts.map((a) => (
                      <div
                        key={a.id}
                        className="p-2 rounded border border-rose-500/30 bg-rose-500/10 text-[11px]"
                      >
                        {a.message}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Link
                  href={`/fleet/${selected.id}`}
                  className="w-full py-2 px-3 rounded-md bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium flex items-center justify-center gap-1.5"
                >
                  <span>Buka Detail & Riwayat</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
                {!selected.goLiveAt && (
                  <Link
                    href={`/onboarding?sppgId=${encodeURIComponent(selected.id)}`}
                    className="w-full py-1.5 px-3 rounded-md border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-medium flex items-center justify-center gap-1.5"
                  >
                    <span>Lanjutkan Onboarding →</span>
                  </Link>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
