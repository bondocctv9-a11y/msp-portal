"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Laptop,
  Plus,
  Search,
  Server,
  ShieldAlert,
  Terminal,
  Trash2,
  Wifi,
  WifiOff,
} from "lucide-react";

export interface RemoteSppgRow {
  id: string;
  code: string;
  name: string;
  cluster: string;
  tenantName: string;
  wgIp: string | null;
  wgOk: boolean;
  tailscaleIp: string | null;
  tailscaleOk: boolean;
  lastSeenAt: string | null;
}

export interface TechWgPeerRow {
  id: string;
  label: string;
  wgIp: string;
  wgPublicKey: string;
  isActive: boolean;
  createdAt: string;
  userName: string;
  userEmail: string;
}

interface RemoteAccessViewProps {
  initialSppgs: RemoteSppgRow[];
  initialPeers: TechWgPeerRow[];
  currentUserRole: string;
  wgEndpoint: string;
  wgSubnet: string;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function RemoteAccessView({
  initialSppgs,
  initialPeers,
  currentUserRole,
  wgEndpoint,
  wgSubnet,
}: RemoteAccessViewProps) {
  const [activeTab, setActiveTab] = useState<"sppg" | "devices">("sppg");
  const [search, setSearch] = useState("");
  const [clusterFilter, setClusterFilter] = useState("ALL");
  const [wgFilter, setWgFilter] = useState<"ALL" | "ONLINE" | "OFFLINE">("ALL");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [peers, setPeers] = useState<TechWgPeerRow[]>(initialPeers);
  const [newLabel, setNewLabel] = useState("");
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [peerError, setPeerError] = useState<string | null>(null);
  const [generatedConfig, setGeneratedConfig] = useState<{
    label: string;
    wgIp: string;
    configText: string;
  } | null>(null);

  const clusters = useMemo(() => {
    const set = new Set(initialSppgs.map((s) => s.cluster).filter(Boolean));
    return Array.from(set).sort();
  }, [initialSppgs]);

  const kpis = useMemo(() => {
    const total = initialSppgs.length;
    const wgOnline = initialSppgs.filter((s) => s.wgOk && s.wgIp).length;
    const wgRegistered = initialSppgs.filter((s) => Boolean(s.wgIp)).length;
    const wgOffline = total - wgOnline;
    return { total, wgOnline, wgRegistered, wgOffline };
  }, [initialSppgs]);

  const filteredSppgs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialSppgs.filter((s) => {
      if (clusterFilter !== "ALL" && s.cluster !== clusterFilter) return false;
      if (wgFilter === "ONLINE" && !(s.wgOk && s.wgIp)) return false;
      if (wgFilter === "OFFLINE" && s.wgOk && s.wgIp) return false;
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.tenantName.toLowerCase().includes(q) ||
        (s.wgIp ?? "").toLowerCase().includes(q) ||
        (s.tailscaleIp ?? "").toLowerCase().includes(q)
      );
    });
  }, [initialSppgs, search, clusterFilter, wgFilter]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // fallback ignore
    }
  };

  const handleCreatePeer = async (e: React.FormEvent) => {
    e.preventDefault();
    setPeerError(null);
    const label = newLabel.trim();
    if (!label) {
      setPeerError("Nama/label perangkat wajib diisi.");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/remote/peers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPeerError(data.error || "Gagal membuat profil WireGuard.");
        return;
      }
      const created: TechWgPeerRow = {
        id: data.peer.id,
        label: data.peer.label,
        wgIp: data.peer.wgIp,
        wgPublicKey: data.peer.wgPublicKey,
        isActive: data.peer.isActive,
        createdAt: data.peer.createdAt,
        userName: data.peer.user?.name ?? "-",
        userEmail: data.peer.user?.email ?? "-",
      };
      setPeers((prev) => [created, ...prev]);
      setGeneratedConfig({
        label: created.label,
        wgIp: created.wgIp,
        configText: data.configText,
      });
      setNewLabel("");
    } catch {
      setPeerError("Terjadi kesalahan jaringan saat membuat profil WireGuard.");
    } finally {
      setCreating(false);
    }
  };

  const handleDeletePeer = async (peer: TechWgPeerRow) => {
    if (
      !window.confirm(
        `Cabut & hapus akses WireGuard untuk "${peer.label}" (${peer.wgIp})? Perangkat ini tidak akan bisa terhubung lagi setelah sinkronisasi (≤ 1 menit).`
      )
    ) {
      return;
    }
    setPeerError(null);
    setDeletingId(peer.id);
    try {
      const res = await fetch(
        `/api/remote/peers?peerId=${encodeURIComponent(peer.id)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setPeerError(data.error || "Gagal menghapus perangkat.");
        return;
      }
      setPeers((prev) => prev.filter((p) => p.id !== peer.id));
      if (generatedConfig?.wgIp === peer.wgIp) {
        setGeneratedConfig(null);
      }
    } catch {
      setPeerError("Terjadi kesalahan jaringan saat menghapus perangkat.");
    } finally {
      setDeletingId(null);
    }
  };

  const downloadConfFile = (label: string, configText: string) => {
    const safeName = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const blob = new Blob([configText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `msp-wg-${safeName || "device"}.conf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold tracking-tight flex items-center gap-2">
            <Laptop className="w-5 h-5 text-[var(--accent-primary)]" />
            Remote Access WireGuard (MSP)
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Akses remote SSH/ping ke Mini PC SPPG di luar jaringan lokal melalui tunnel{" "}
            <span className="font-mono">wg0</span> ({wgSubnet} • Endpoint:{" "}
            <span className="font-mono">{wgEndpoint}</span>). Tidak menyentuh Tailscale BGN.
          </p>
        </div>
        <div className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 self-start">
          <button
            type="button"
            onClick={() => setActiveTab("sppg")}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
              activeTab === "sppg"
                ? "bg-[var(--accent-primary)] text-white"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            }`}
          >
            Daftar IP WireGuard SPPG
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("devices")}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
              activeTab === "devices"
                ? "bg-[var(--accent-primary)] text-white"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            }`}
          >
            Perangkat Remote Saya ({peers.length})
          </button>
        </div>
      </div>

      {activeTab === "sppg" ? (
        <div className="space-y-4">
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="text-[11px] text-[var(--text-muted)]">Total Unit SPPG</div>
              <div className="text-2xl font-semibold mt-0.5">{kpis.total}</div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                <Wifi className="w-3.5 h-3.5 text-emerald-500" />
                WireGuard Online
              </div>
              <div className="text-2xl font-semibold mt-0.5 text-emerald-500">
                {kpis.wgOnline}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                <WifiOff className="w-3.5 h-3.5 text-rose-500" />
                WireGuard Offline / Belum
              </div>
              <div className="text-2xl font-semibold mt-0.5 text-rose-500">
                {kpis.wgOffline}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="text-[11px] text-[var(--text-muted)]">IP WG Terdaftar</div>
              <div className="text-2xl font-semibold mt-0.5">{kpis.wgRegistered}</div>
            </div>
          </div>

          {/* Filters */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 flex flex-col md:flex-row gap-2.5 md:items-center md:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode SPPG, nama, yayasan, IP WG, atau IP Tailscale..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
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
                value={wgFilter}
                onChange={(e) => setWgFilter(e.target.value as "ALL" | "ONLINE" | "OFFLINE")}
                className="px-2.5 py-1.5 text-xs rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="ALL">Semua Status WG</option>
                <option value="ONLINE">WG Online</option>
                <option value="OFFLINE">WG Offline / Belum</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">SPPG</th>
                    <th className="text-left px-3 py-2 font-medium">Status WG</th>
                    <th className="text-left px-3 py-2 font-medium">IP WireGuard (wg0)</th>
                    <th className="text-left px-3 py-2 font-medium">IP Tailscale (BGN)</th>
                    <th className="text-left px-3 py-2 font-medium">Aksi Remote</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredSppgs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-3 py-8 text-center text-[var(--text-muted)]"
                      >
                        Tidak ada unit SPPG yang cocok dengan filter pencarian.
                      </td>
                    </tr>
                  ) : (
                    filteredSppgs.map((s) => {
                      const online = s.wgOk && Boolean(s.wgIp);
                      const sshCmd = s.wgIp ? `ssh ubuntu@${s.wgIp}` : "";
                      const pingCmd = s.wgIp ? `ping -c 4 ${s.wgIp}` : "";
                      return (
                        <tr
                          key={s.id}
                          className="hover:bg-[var(--bg-subtle)]/50 transition-colors"
                        >
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-[var(--text-primary)]">
                              {s.code} — {s.name}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {s.tenantName} • {s.cluster}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            {online ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-500">
                                <Wifi className="w-3 h-3" />
                                ONLINE
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-500">
                                <WifiOff className="w-3 h-3" />
                                {s.wgIp ? "OFFLINE" : "BELUM WG"}
                              </span>
                            )}
                            <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                              Seen: {formatDateTime(s.lastSeenAt)}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono">
                            {s.wgIp ? (
                              <span className="text-[var(--text-primary)] font-medium">
                                {s.wgIp}
                              </span>
                            ) : (
                              <span className="text-[var(--text-muted)]">-</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-mono">
                            {s.tailscaleIp ? (
                              <span
                                className={
                                  s.tailscaleOk
                                    ? "text-emerald-500"
                                    : "text-[var(--text-muted)]"
                                }
                              >
                                {s.tailscaleIp}
                              </span>
                            ) : (
                              <span className="text-[var(--text-muted)]">-</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {s.wgIp ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => copyText(`ssh-${s.id}`, sshCmd)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-[11px] font-medium cursor-pointer"
                                    title={sshCmd}
                                  >
                                    {copiedKey === `ssh-${s.id}` ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-500" />
                                        Tersalin
                                      </>
                                    ) : (
                                      <>
                                        <Terminal className="w-3 h-3" />
                                        Salin SSH
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => copyText(`ping-${s.id}`, pingCmd)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-[11px] font-medium cursor-pointer"
                                    title={pingCmd}
                                  >
                                    {copiedKey === `ping-${s.id}` ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-500" />
                                        Tersalin
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        Salin Ping
                                      </>
                                    )}
                                  </button>
                                </>
                              ) : (
                                <Link
                                  href="/provisioning"
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-500/30 bg-amber-500/10 text-amber-500 text-[11px] font-medium"
                                >
                                  Provisioning
                                </Link>
                              )}
                              <Link
                                href={`/fleet/${s.id}`}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-[11px] text-[var(--text-secondary)]"
                              >
                                <ExternalLink className="w-3 h-3" />
                                Detail
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Create peer form */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div>
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Server className="w-4 h-4 text-[var(--accent-primary)]" />
                Buat Profil WireGuard Baru (Laptop / HP Teknisi)
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Sistem akan mengalokasikan IP di rentang{" "}
                <span className="font-mono">10.200.0.201–250</span>. Private key hanya dibuat di
                memori dan <strong>tidak pernah disimpan di database</strong>.
              </p>
            </div>

            <form
              onSubmit={handleCreatePeer}
              className="flex flex-col sm:flex-row gap-2 sm:items-center"
            >
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                maxLength={60}
                placeholder="Contoh: Laptop Budi, HP Lapangan Andi"
                className="flex-1 max-w-md px-3 py-1.5 text-xs rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--accent-primary)] text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {creating ? "Membuat..." : "Generate Profil .conf"}
              </button>
            </form>

            {peerError && (
              <div className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
                {peerError}
              </div>
            )}

            {generatedConfig && (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="flex items-start gap-2 text-xs text-amber-600 dark:text-amber-400">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">
                        Simpan config ini sekarang ({generatedConfig.label} •{" "}
                        <span className="font-mono">{generatedConfig.wgIp}</span>)
                      </div>
                      <div className="text-[11px] opacity-90">
                        Private key hanya ditampilkan <strong>satu kali</strong>. Setelah Anda
                        menutup atau memuat ulang halaman, file .conf tidak dapat diambil lagi.
                        Sinkronisasi ke server WireGuard berlangsung otomatis ≤ 1 menit.
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => copyText("gen-conf", generatedConfig.configText)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium cursor-pointer"
                    >
                      {copiedKey === "gen-conf" ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Salin Config
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadConfFile(generatedConfig.label, generatedConfig.configText)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[var(--accent-primary)] text-white text-xs font-medium cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download .conf
                    </button>
                  </div>
                </div>
                <pre className="p-2.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[11px] font-mono overflow-x-auto select-all">
                  {generatedConfig.configText}
                </pre>
              </div>
            )}
          </div>

          {/* Registered devices table */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                Perangkat Terdaftar{" "}
                {currentUserRole === "superadmin" ? "(Semua Teknisi)" : "(Milik Saya)"}
              </h3>
              <span className="text-[11px] text-[var(--text-muted)]">
                Total: {peers.length} perangkat
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">Label Perangkat</th>
                    <th className="text-left px-3 py-2 font-medium">IP WireGuard</th>
                    {currentUserRole === "superadmin" && (
                      <th className="text-left px-3 py-2 font-medium">Pemilik</th>
                    )}
                    <th className="text-left px-3 py-2 font-medium">Public Key</th>
                    <th className="text-left px-3 py-2 font-medium">Dibuat</th>
                    <th className="text-right px-3 py-2 font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {peers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={currentUserRole === "superadmin" ? 6 : 5}
                        className="px-3 py-8 text-center text-[var(--text-muted)]"
                      >
                        Belum ada perangkat remote terdaftar. Buat profil `.conf` di atas untuk
                        mulai mengakses SPPG dari luar jaringan.
                      </td>
                    </tr>
                  ) : (
                    peers.map((p) => (
                      <tr key={p.id} className="hover:bg-[var(--bg-subtle)]/50">
                        <td className="px-3 py-2.5 font-medium">{p.label}</td>
                        <td className="px-3 py-2.5 font-mono text-emerald-500">{p.wgIp}</td>
                        {currentUserRole === "superadmin" && (
                          <td className="px-3 py-2.5">
                            <div>{p.userName}</div>
                            <div className="text-[10px] text-[var(--text-muted)]">
                              {p.userEmail}
                            </div>
                          </td>
                        )}
                        <td
                          className="px-3 py-2.5 font-mono text-[11px] text-[var(--text-muted)]"
                          title={p.wgPublicKey}
                        >
                          {p.wgPublicKey.slice(0, 14)}…{p.wgPublicKey.slice(-6)}
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-[var(--text-muted)]">
                          {formatDateTime(p.createdAt)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            disabled={deletingId === p.id}
                            onClick={() => handleDeletePeer(p)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 text-[11px] font-medium disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            {deletingId === p.id ? "Menghapus..." : "Hapus / Cabut"}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
