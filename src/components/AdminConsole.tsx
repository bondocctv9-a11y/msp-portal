"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  GitBranch,
  History,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Server,
  Terminal,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { SystemUpdatesCard } from "./SystemUpdatesCard";

interface TenantRow {
  id: string;
  code: string;
  name: string;
  picName: string | null;
  picPhone: string | null;
  _count: { sppgs: number; users: number };
}

interface SppgRow {
  id: string;
  code: string;
  name: string;
  cluster: string;
  address: string | null;
  nvrLocalIp: string | null;
  targetCameraCount: number;
  tenantId: string;
  tenantName: string;
}

interface AuditRow {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata: unknown;
  userEmail: string | null;
  createdAt: string;
}

function formatAuditMeta(meta: unknown): string {
  if (!meta || typeof meta !== "object") return "";
  const entries = Object.entries(meta as Record<string, unknown>)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .slice(0, 4)
    .map(([k, v]) => `${k}=${String(v)}`);
  return entries.join(" • ");
}

export function AdminConsole({
  initialTenants,
  initialSppgs,
  initialAudits,
}: {
  initialTenants: TenantRow[];
  initialSppgs: SppgRow[];
  initialAudits: AuditRow[];
}) {
  const [tab, setTab] = useState<"SPPG" | "TENANT" | "AUDIT" | "SYSTEM">("SPPG");
  const [tenants, setTenants] = useState(initialTenants);
  const [sppgs, setSppgs] = useState(initialSppgs);
  const [audits, setAudits] = useState(initialAudits);

  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
    actionHref?: string;
    actionLabel?: string;
  } | null>(null);

  // Tenant form & edit state
  const [tCode, setTCode] = useState("");
  const [tName, setTName] = useState("");
  const [tPic, setTPic] = useState("");
  const [tPhone, setTPhone] = useState("");
  const [editingTenantId, setEditingTenantId] = useState<string | null>(null);
  const [editTenant, setEditTenant] = useState({ name: "", picName: "", picPhone: "" });

  // SPPG form, search & edit state
  const [sCode, setSCode] = useState("");
  const [sName, setSName] = useState("");
  const [sTenantId, setSTenantId] = useState(initialTenants[0]?.id ?? "");
  const [sCluster, setSCluster] = useState("Jabodetabek");
  const [sAddress, setSAddress] = useState("");
  const [sNvrIp, setSNvrIp] = useState("192.168.1.100");
  const [sTargetCam, setSTargetCam] = useState(10);
  const [sppgSearch, setSppgSearch] = useState("");
  const [clusterFilter, setClusterFilter] = useState("ALL");
  const [editingSppgId, setEditingSppgId] = useState<string | null>(null);
  const [editSppg, setEditSppg] = useState({
    name: "",
    cluster: "",
    address: "",
    nvrLocalIp: "",
    targetCameraCount: 10,
    tenantId: "",
  });

  // Audit filter state
  const [auditActionFilter, setAuditActionFilter] = useState("ALL");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditLoading, setAuditLoading] = useState(false);

  const clusters = useMemo(
    () => Array.from(new Set(sppgs.map((s) => s.cluster))).sort(),
    [sppgs]
  );

  const filteredSppgs = useMemo(() => {
    const q = sppgSearch.trim().toLowerCase();
    return sppgs.filter((s) => {
      if (clusterFilter !== "ALL" && s.cluster !== clusterFilter) return false;
      if (
        q &&
        !s.code.toLowerCase().includes(q) &&
        !s.name.toLowerCase().includes(q) &&
        !s.tenantName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [sppgs, sppgSearch, clusterFilter]);

  const auditActions = useMemo(
    () => Array.from(new Set(audits.map((a) => a.action))).sort(),
    [audits]
  );

  const filteredAudits = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return audits.filter((a) => {
      if (auditActionFilter !== "ALL" && a.action !== auditActionFilter) return false;
      if (q) {
        const metaStr = formatAuditMeta(a.metadata).toLowerCase();
        if (
          !a.action.toLowerCase().includes(q) &&
          !a.targetType.toLowerCase().includes(q) &&
          !(a.userEmail ?? "").toLowerCase().includes(q) &&
          !metaStr.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [audits, auditActionFilter, auditSearch]);

  const refreshAudits = async (actionOverride?: string) => {
    setAuditLoading(true);
    try {
      const actionParam =
        actionOverride && actionOverride !== "ALL"
          ? `?action=${encodeURIComponent(actionOverride)}&limit=50`
          : "?limit=50";
      const res = await fetch(`/api/admin/audit-logs${actionParam}`);
      if (res.ok) {
        const data = await res.json();
        setAudits(data.audits);
      }
    } finally {
      setAuditLoading(false);
    }
  };

  // --- Tenant handlers ---
  const createTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const res = await fetch("/api/admin/tenants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: tCode, name: tName, picName: tPic, picPhone: tPhone }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Gagal menambah tenant." });
      return;
    }
    setTenants((prev) => [...prev, data.tenant]);
    if (!sTenantId) setSTenantId(data.tenant.id);
    setTCode("");
    setTName("");
    setTPic("");
    setTPhone("");
    setNotice({ type: "success", text: `Tenant ${data.tenant.code} berhasil ditambahkan.` });
    void refreshAudits();
  };

  const startEditTenant = (t: TenantRow) => {
    setEditingTenantId(t.id);
    setEditTenant({
      name: t.name,
      picName: t.picName ?? "",
      picPhone: t.picPhone ?? "",
    });
  };

  const saveEditTenant = async (tenantId: string) => {
    setNotice(null);
    const res = await fetch("/api/admin/tenants", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenantId, ...editTenant }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Gagal memperbarui tenant." });
      return;
    }
    setTenants((prev) => prev.map((t) => (t.id === tenantId ? data.tenant : t)));
    setEditingTenantId(null);
    setNotice({ type: "success", text: `Tenant ${data.tenant.code} diperbarui.` });
    void refreshAudits();
  };

  const deleteTenant = async (t: TenantRow) => {
    if (!window.confirm(`Hapus tenant ${t.code} (${t.name}) secara permanen?`)) return;
    setNotice(null);
    const res = await fetch(`/api/admin/tenants?tenantId=${encodeURIComponent(t.id)}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Gagal menghapus tenant." });
      return;
    }
    setTenants((prev) => prev.filter((row) => row.id !== t.id));
    setNotice({ type: "success", text: `Tenant ${t.code} berhasil dihapus.` });
    void refreshAudits();
  };

  // --- SPPG handlers ---
  const createSppg = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const res = await fetch("/api/admin/sppgs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: sCode,
        name: sName,
        tenantId: sTenantId,
        cluster: sCluster,
        address: sAddress,
        nvrLocalIp: sNvrIp,
        targetCameraCount: sTargetCam,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Gagal menambah SPPG." });
      return;
    }
    setSppgs((prev) => [
      ...prev,
      {
        id: data.sppg.id,
        code: data.sppg.code,
        name: data.sppg.name,
        cluster: data.sppg.cluster,
        address: data.sppg.address,
        nvrLocalIp: data.sppg.nvrLocalIp,
        targetCameraCount: data.sppg.targetCameraCount,
        tenantId: data.sppg.tenantId,
        tenantName: data.sppg.tenant.name,
      },
    ]);
    setSCode("");
    setSName("");
    setSAddress("");
    setSTargetCam(10);
    setNotice({
      type: "success",
      text: `SPPG ${data.sppg.code} berhasil dibuat. Lanjutkan setup token & Mini PC.`,
      actionHref: `/provisioning?sppgId=${encodeURIComponent(data.sppg.id)}`,
      actionLabel: "Mulai Provisioning →",
    });
    void refreshAudits();
  };

  const startEditSppg = (s: SppgRow) => {
    setEditingSppgId(s.id);
    setEditSppg({
      name: s.name,
      cluster: s.cluster,
      address: s.address ?? "",
      nvrLocalIp: s.nvrLocalIp ?? "",
      targetCameraCount: s.targetCameraCount,
      tenantId: s.tenantId,
    });
  };

  const saveEditSppg = async (sppgId: string) => {
    setNotice(null);
    const res = await fetch("/api/admin/sppgs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sppgId, action: "update", ...editSppg }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Gagal memperbarui SPPG." });
      return;
    }
    setSppgs((prev) =>
      prev.map((s) =>
        s.id === sppgId
          ? {
              ...s,
              name: data.sppg.name,
              cluster: data.sppg.cluster,
              address: data.sppg.address,
              nvrLocalIp: data.sppg.nvrLocalIp,
              targetCameraCount: data.sppg.targetCameraCount,
              tenantId: data.sppg.tenantId,
              tenantName: data.sppg.tenant.name,
            }
          : s
      )
    );
    setEditingSppgId(null);
    setNotice({ type: "success", text: `SPPG ${data.sppg.code} diperbarui.` });
    void refreshAudits();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold leading-tight">
            Admin Master Data &amp; Audit Logs
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Kelola master data Yayasan/Mitra, unit SPPG, dan riwayat audit sistem.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/provisioning"
            className="px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Terminal className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            <span>Provisioning Mini PC</span>
          </Link>
          <Link
            href="/admin/users"
            className="px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Users className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            <span>Manajemen User</span>
          </Link>
        </div>
      </div>

      {/* Notice Banner (Success vs Error) */}
      {notice && (
        <div
          className={`p-2.5 rounded-md border text-xs flex items-center justify-between gap-2 ${
            notice.type === "error"
              ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span>{notice.text}</span>
            {notice.actionHref && notice.actionLabel && (
              <Link
                href={notice.actionHref}
                className="font-semibold underline hover:opacity-80"
              >
                {notice.actionLabel}
              </Link>
            )}
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-0.5 hover:opacity-75 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs w-fit">
        {(
          [
            ["SPPG", `Unit SPPG (${sppgs.length})`, Server],
            ["TENANT", `Tenant / Yayasan (${tenants.length})`, Building2],
            ["AUDIT", `Audit Logs (${audits.length})`, History],
            ["SYSTEM", "Sistem & Update", GitBranch],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 rounded font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              tab === key
                ? "bg-[var(--accent-primary)] text-white"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* TAB: UNIT SPPG & TOKEN */}
      {tab === "SPPG" && (
        <div className="space-y-4">
          <form
            onSubmit={createSppg}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
          >
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>Tambah Unit SPPG & Generate Token</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={sCode}
                onChange={(e) => setSCode(e.target.value)}
                placeholder="Kode (SPPG-JKT-005)"
                className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                required
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                placeholder="Nama SPPG"
                className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                required
                value={sCluster}
                onChange={(e) => setSCluster(e.target.value)}
                placeholder="Klaster (Jabodetabek)"
                className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <select
                value={sTenantId}
                onChange={(e) => setSTenantId(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} — {t.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={sNvrIp}
                onChange={(e) => setSNvrIp(e.target.value)}
                placeholder="IP NVR Lokal"
                className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="number"
                min={10}
                value={sTargetCam}
                onChange={(e) => setSTargetCam(Number(e.target.value))}
                placeholder="Target Kamera"
                title="Target minimum kamera (standar Juknis: 10)"
                className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                value={sAddress}
                onChange={(e) => setSAddress(e.target.value)}
                placeholder="Alamat (opsional)"
                className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 rounded bg-[var(--accent-primary)] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Simpan SPPG</span>
            </button>
          </form>

          {/* Search & Cluster Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={sppgSearch}
                onChange={(e) => setSppgSearch(e.target.value)}
                placeholder="Cari kode SPPG, nama, atau yayasan..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            </div>
            <select
              value={clusterFilter}
              onChange={(e) => setClusterFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            >
              <option value="ALL">Semua Klaster</option>
              {clusters.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] text-xs">
            {filteredSppgs.length === 0 ? (
              <div className="py-8 text-center text-[var(--text-muted)]">
                Tidak ada unit SPPG sesuai pencarian.
              </div>
            ) : (
              filteredSppgs.map((s) =>
                editingSppgId === s.id ? (
                  <div key={s.id} className="p-3 bg-[var(--bg-subtle)]/50 space-y-2">
                    <div className="font-mono font-semibold text-[11px]">
                      Edit {s.code}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={editSppg.name}
                        onChange={(e) =>
                          setEditSppg((p) => ({ ...p, name: e.target.value }))
                        }
                        placeholder="Nama SPPG"
                        className="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                      <input
                        type="text"
                        value={editSppg.cluster}
                        onChange={(e) =>
                          setEditSppg((p) => ({ ...p, cluster: e.target.value }))
                        }
                        placeholder="Klaster"
                        className="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                      <select
                        value={editSppg.tenantId}
                        onChange={(e) =>
                          setEditSppg((p) => ({ ...p, tenantId: e.target.value }))
                        }
                        className="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      >
                        {tenants.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.code} — {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={editSppg.nvrLocalIp}
                        onChange={(e) =>
                          setEditSppg((p) => ({ ...p, nvrLocalIp: e.target.value }))
                        }
                        placeholder="IP NVR Lokal"
                        className="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                      <input
                        type="number"
                        min={1}
                        value={editSppg.targetCameraCount}
                        onChange={(e) =>
                          setEditSppg((p) => ({
                            ...p,
                            targetCameraCount: Number(e.target.value),
                          }))
                        }
                        placeholder="Target Kamera"
                        className="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                      <input
                        type="text"
                        value={editSppg.address}
                        onChange={(e) =>
                          setEditSppg((p) => ({ ...p, address: e.target.value }))
                        }
                        placeholder="Alamat"
                        className="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => void saveEditSppg(s.id)}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] cursor-pointer"
                      >
                        Simpan Perubahan
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSppgId(null)}
                        className="px-2.5 py-1 rounded border border-[var(--border-subtle)] text-[11px] cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    key={s.id}
                    className="p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-semibold">
                        {s.code} — {s.name}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {s.cluster} • {s.tenantName} • NVR: {s.nvrLocalIp ?? "-"} • Target:{" "}
                        {s.targetCameraCount} kamera
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEditSppg(s)}
                        className="px-2.5 py-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <Link
                        href={`/provisioning?sppgId=${encodeURIComponent(s.id)}`}
                        className="px-2.5 py-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-[11px] font-medium inline-flex items-center gap-1"
                      >
                        <Terminal className="w-3 h-3" />
                        <span>Provisioning</span>
                      </Link>
                    </div>
                  </div>
                )
              )
            )}
          </div>
        </div>
      )}

      {/* TAB: TENANT / YAYASAN */}
      {tab === "TENANT" && (
        <div className="space-y-4">
          <form
            onSubmit={createTenant}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
          >
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>Tambah Tenant / Yayasan Mitra</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <input
                type="text"
                required
                value={tCode}
                onChange={(e) => setTCode(e.target.value)}
                placeholder="Kode (TNT-CONTOH)"
                className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                required
                value={tName}
                onChange={(e) => setTName(e.target.value)}
                placeholder="Nama Yayasan / Mitra"
                className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                value={tPic}
                onChange={(e) => setTPic(e.target.value)}
                placeholder="Nama PIC"
                className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                value={tPhone}
                onChange={(e) => setTPhone(e.target.value)}
                placeholder="No. HP / WA PIC"
                className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 rounded bg-[var(--accent-primary)] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Simpan Tenant</span>
            </button>
          </form>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] text-xs">
            {tenants.map((t) =>
              editingTenantId === t.id ? (
                <div key={t.id} className="p-3 bg-[var(--bg-subtle)]/50 space-y-2">
                  <div className="font-mono font-semibold text-[11px]">Edit {t.code}</div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={editTenant.name}
                      onChange={(e) =>
                        setEditTenant((p) => ({ ...p, name: e.target.value }))
                      }
                      placeholder="Nama Yayasan"
                      className="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    />
                    <input
                      type="text"
                      value={editTenant.picName}
                      onChange={(e) =>
                        setEditTenant((p) => ({ ...p, picName: e.target.value }))
                      }
                      placeholder="Nama PIC"
                      className="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    />
                    <input
                      type="text"
                      value={editTenant.picPhone}
                      onChange={(e) =>
                        setEditTenant((p) => ({ ...p, picPhone: e.target.value }))
                      }
                      placeholder="No. HP PIC"
                      className="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    />
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => void saveEditTenant(t.id)}
                      className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] cursor-pointer"
                    >
                      Simpan
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTenantId(null)}
                      className="px-2.5 py-1 rounded border border-[var(--border-subtle)] text-[11px] cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  key={t.id}
                  className="p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold">
                      {t.code} — {t.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      PIC: {t.picName ?? "-"} {t.picPhone ? `(${t.picPhone})` : ""} •{" "}
                      {t._count.sppgs} SPPG • {t._count.users} User
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEditTenant(t)}
                      className="px-2.5 py-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={t._count.sppgs > 0 || t._count.users > 0}
                      onClick={() => void deleteTenant(t)}
                      title={
                        t._count.sppgs > 0 || t._count.users > 0
                          ? "Tidak dapat dihapus selama masih ada SPPG atau user terkait"
                          : "Hapus tenant"
                      }
                      className="px-2.5 py-1 rounded border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-[11px] inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* TAB: AUDIT LOGS */}
      {tab === "AUDIT" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Cari aksi, email user, atau metadata..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            </div>
            <select
              value={auditActionFilter}
              onChange={(e) => {
                setAuditActionFilter(e.target.value);
                void refreshAudits(e.target.value);
              }}
              className="px-2.5 py-1.5 text-xs rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            >
              <option value="ALL">Semua Aksi</option>
              {auditActions.map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void refreshAudits(auditActionFilter)}
              disabled={auditLoading}
              className="px-2.5 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${auditLoading ? "animate-spin" : ""}`} />
              <span>Muat Ulang</span>
            </button>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] text-xs">
            {filteredAudits.length === 0 ? (
              <div className="py-8 text-center text-[var(--text-muted)]">
                Tidak ada log audit yang cocok.
              </div>
            ) : (
              filteredAudits.map((a) => {
                const metaText = formatAuditMeta(a.metadata);
                return (
                  <div
                    key={a.id}
                    className="p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <div className="font-mono font-semibold text-[11px]">{a.action}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {a.targetType} • {a.userEmail ?? "system"}
                        {metaText ? ` • ${metaText}` : ""}
                      </div>
                    </div>
                    <div className="text-[10px] font-mono text-[var(--text-muted)]">
                      {new Date(a.createdAt).toLocaleString("id-ID")}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB: SISTEM & UPDATE */}
      {tab === "SYSTEM" && <SystemUpdatesCard onNotice={setNotice} />}
    </div>
  );
}
