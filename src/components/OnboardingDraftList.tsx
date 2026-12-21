"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Plus, Rocket, Trash2 } from "lucide-react";

export interface OnboardingDraftRow {
  id: string;
  code: string;
  name: string;
  onboardingStep: number;
  picName: string | null;
  city: string | null;
  sppgCount: number;
  userCount: number;
  updatedAt: string;
}

export function OnboardingDraftList({
  initialDrafts,
  isSuperadmin,
}: {
  initialDrafts: OnboardingDraftRow[];
  isSuperadmin: boolean;
}) {
  const router = useRouter();
  const [drafts, setDrafts] = useState(initialDrafts);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const createNewDraft = async () => {
    setCreating(true);
    setNotice(null);
    try {
      const res = await fetch("/api/onboarding/draft", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: data.error ?? "Gagal membuat draft onboarding." });
        return;
      }
      router.push(`/onboarding/${data.tenant.id}`);
    } finally {
      setCreating(false);
    }
  };

  const deleteDraft = async (d: OnboardingDraftRow) => {
    const hasData = d.sppgCount > 0 || d.userCount > 0;
    let url = `/api/onboarding/draft?tenantId=${encodeURIComponent(d.id)}`;

    if (hasData) {
      const typed = window.prompt(
        `HAPUS PERMANEN (CASCADE) DRAFT ${d.code} (${d.name})\n` +
          `Ini akan menghapus ${d.sppgCount} SPPG dan ${d.userCount} akun terkait.\n\n` +
          `Ketik persis "${d.code}" untuk konfirmasi:`
      );
      if (typed === null) return;
      url = `/api/admin/tenants?tenantId=${encodeURIComponent(d.id)}&force=true&confirmCode=${encodeURIComponent(typed.trim())}`;
    } else if (!window.confirm(`Hapus draft onboarding ${d.code} (${d.name})?`)) {
      return;
    }

    setNotice(null);
    const res = await fetch(url, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Gagal menghapus draft." });
      return;
    }
    setDrafts((prev) => prev.filter((row) => row.id !== d.id));
    setNotice({
      type: "success",
      text: hasData
        ? `Draft ${d.code} dan seluruh data terkait berhasil dihapus permanen.`
        : `Draft ${d.code} berhasil dihapus.`,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold leading-tight flex items-center gap-2">
            <Rocket className="w-5 h-5 text-[var(--accent-primary)]" />
            <span>Daftar Draft Onboarding</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Setiap onboarding baru adalah draft Yayasan / Mitra. Setelah resmi Go-Live, data otomatis pindah ke daftar Klien (/tenants).
          </p>
        </div>

        {isSuperadmin && (
          <button
            type="button"
            disabled={creating}
            onClick={() => void createNewDraft()}
            className="px-3 py-1.5 rounded-md bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{creating ? "Membuat Draft..." : "Onboarding Baru"}</span>
          </button>
        )}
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

      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] font-semibold text-[var(--text-secondary)]">
                <th className="py-2.5 px-3">Kode &amp; Nama Yayasan</th>
                <th className="py-2.5 px-3">PIC &amp; Kota</th>
                <th className="py-2.5 px-3">Progres</th>
                <th className="py-2.5 px-3">SPPG / User</th>
                <th className="py-2.5 px-3">Diperbarui</th>
                <th className="py-2.5 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {drafts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[var(--text-muted)]">
                    Belum ada draft onboarding aktif. Klik <strong>Onboarding Baru</strong> untuk memulai.
                  </td>
                </tr>
              ) : (
                drafts.map((d) => (
                  <tr key={d.id} className="hover:bg-[var(--bg-subtle)]/50">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold">{d.name}</div>
                      <div className="text-[11px] font-mono text-[var(--text-muted)]">
                        {d.code}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div>{d.picName ?? "-"}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{d.city ?? "-"}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-semibold">
                        Tab {d.onboardingStep} / 5
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      {d.sppgCount} SPPG • {d.userCount} user
                    </td>
                    <td className="py-2.5 px-3 text-[11px] font-mono text-[var(--text-muted)]">
                      {new Date(d.updatedAt).toLocaleString("id-ID")}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/onboarding/${d.id}`}
                          className="px-2.5 py-1 rounded bg-[var(--accent-primary)] text-white text-[11px] font-medium inline-flex items-center gap-1"
                        >
                          <span>Lanjutkan</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                        {isSuperadmin && (
                          <button
                            type="button"
                            onClick={() => void deleteDraft(d)}
                            title={
                              d.sppgCount > 0 || d.userCount > 0
                                ? "Hapus permanen (cascade) — wajib ketik kode Tenant"
                                : "Hapus draft"
                            }
                            className="px-2 py-1 rounded border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-[11px] cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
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
