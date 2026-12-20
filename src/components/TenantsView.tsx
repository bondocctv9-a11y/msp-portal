"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Building2, Pencil, Rocket, Search, Trash2, Users } from "lucide-react";

export interface TenantListRow {
  id: string;
  code: string;
  name: string;
  picName: string | null;
  picPhone: string | null;
  sppgTotal: number;
  sppgGoLive: number;
  clientUserCount: number;
  totalUserCount: number;
}

export function TenantsView({ initialTenants }: { initialTenants: TenantListRow[] }) {
  const [tenants, setTenants] = useState(initialTenants);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tenants;
    return tenants.filter(
      (t) =>
        t.code.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        (t.picName ?? "").toLowerCase().includes(q)
    );
  }, [tenants, search]);

  const kpis = useMemo(() => {
    return {
      totalTenants: tenants.length,
      totalSppgs: tenants.reduce((sum, t) => sum + t.sppgTotal, 0),
      totalGoLive: tenants.reduce((sum, t) => sum + t.sppgGoLive, 0),
      totalClients: tenants.reduce((sum, t) => sum + t.clientUserCount, 0),
    };
  }, [tenants]);

  const handleDelete = async (t: TenantListRow) => {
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
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold leading-tight flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[var(--accent-primary)]" />
            <span>Klien &amp; Yayasan Mitra</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Satu sumber data klien Yayasan. Gunakan tombol Onboarding untuk menambah atau mengedit tenant melalui wizard terpadu.
          </p>
        </div>

        <Link
          href="/onboarding"
          className="px-3 py-1.5 rounded-md bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium inline-flex items-center gap-1.5"
        >
          <Rocket className="w-3.5 h-3.5" />
          <span>+ Onboarding Baru</span>
        </Link>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Total Yayasan</div>
          <div className="text-2xl font-bold mt-1">{kpis.totalTenants}</div>
        </div>
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Total Unit SPPG</div>
          <div className="text-2xl font-bold mt-1">{kpis.totalSppgs}</div>
        </div>
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Resmi Go-Live</div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {kpis.totalGoLive}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="text-[11px] text-[var(--text-muted)] flex items-center justify-between">
            <span>Akun Client</span>
            <Users className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          </div>
          <div className="text-2xl font-bold mt-1">{kpis.totalClients}</div>
        </div>
      </div>

      {notice && (
        <div
          className={`p-2.5 rounded-md border text-xs ${
            notice.type === "error"
              ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari kode TNT-*, nama yayasan, atau PIC..."
          className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
        />
      </div>

      {/* Table */}
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] font-semibold text-[var(--text-secondary)]">
                <th className="py-2.5 px-3">Kode &amp; Nama Yayasan</th>
                <th className="py-2.5 px-3">PIC &amp; Kontak</th>
                <th className="py-2.5 px-3">SPPG (Go-Live / Total)</th>
                <th className="py-2.5 px-3">Akun Client</th>
                <th className="py-2.5 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[var(--text-muted)]">
                    Tidak ada tenant yang sesuai pencarian.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-[var(--bg-subtle)]/50">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-[var(--text-primary)]">
                        {t.name}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--text-muted)]">
                        {t.code}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div>{t.picName ?? "-"}</div>
                      <div className="text-[11px] font-mono text-[var(--text-muted)]">
                        {t.picPhone ?? "-"}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`font-semibold ${
                          t.sppgTotal > 0 && t.sppgGoLive === t.sppgTotal
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {t.sppgGoLive}
                      </span>{" "}
                      / {t.sppgTotal} unit
                    </td>
                    <td className="py-2.5 px-3">{t.clientUserCount} akun</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/onboarding?tenantId=${encodeURIComponent(t.id)}`}
                          className="px-2.5 py-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-[11px] font-medium inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Kelola / Edit</span>
                        </Link>
                        <button
                          type="button"
                          disabled={t.sppgTotal > 0 || t.totalUserCount > 0}
                          onClick={() => void handleDelete(t)}
                          title={
                            t.sppgTotal > 0 || t.totalUserCount > 0
                              ? "Tidak dapat dihapus selama masih ada SPPG atau user terkait"
                              : "Hapus tenant"
                          }
                          className="px-2 py-1 rounded border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-[11px] inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
