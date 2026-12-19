"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowUpCircle, CheckCircle2, GitBranch, RefreshCw } from "lucide-react";

interface UpdateStatus {
  available: boolean;
  reason?: string;
  branch: string;
  currentCommit?: string;
  currentMessage?: string;
  remoteCommit?: string;
  behindCount: number;
  updateAvailable?: boolean;
  pendingCommits: Array<{ hash: string; message: string }>;
  selfUpdateEnabled: boolean;
  lastUpdateLog?: string;
}

export function SystemUpdatesCard({
  onNotice,
}: {
  onNotice?: (n: { type: "success" | "error"; text: string }) => void;
}) {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [updating, setUpdating] = useState(false);

  const checkUpdates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/system/updates");
      if (res.ok) {
        setStatus(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkUpdates();
  }, [checkUpdates]);

  const triggerUpdate = async () => {
    const confirmed = window.confirm(
      `Mulai update production dari branch origin/${status?.branch ?? "main"}?\n\nServer akan menarik kode terbaru, menjalankan migrasi DB, rebuild, dan restart otomatis (~30–90 detik).`
    );
    if (!confirmed) return;

    setUpdating(true);
    try {
      const res = await fetch("/api/system/updates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotice?.({ type: "error", text: data.error ?? "Gagal memulai update." });
        return;
      }
      onNotice?.({
        type: "success",
        text: data.message ?? "Update dimulai di latar belakang.",
      });
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold flex items-center gap-1.5">
            <GitBranch className="w-4 h-4 text-[var(--accent-primary)]" />
            <span>Pembaruan Aplikasi (GitHub)</span>
          </h2>
          <p className="text-[11px] text-[var(--text-muted)]">
            Cek commit terbaru di repository GitHub dan jalankan 1-klik update di server production.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void checkUpdates()}
          disabled={loading}
          className="px-2.5 py-1.5 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Cek Update GitHub</span>
        </button>
      </div>

      {!status ? (
        <div className="text-xs text-[var(--text-muted)]">Memeriksa status repository...</div>
      ) : (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <div className="p-2.5 rounded bg-[var(--bg-subtle)]">
              <div className="text-[10px] text-[var(--text-muted)]">Branch &amp; Commit Aktif</div>
              <div className="font-mono font-semibold mt-0.5">
                {status.branch} @ {status.currentCommit ?? "-"}
              </div>
              {status.currentMessage && (
                <div className="text-[11px] text-[var(--text-secondary)] truncate">
                  {status.currentMessage}
                </div>
              )}
            </div>

            <div className="p-2.5 rounded bg-[var(--bg-subtle)]">
              <div className="text-[10px] text-[var(--text-muted)]">Status Update</div>
              <div className="mt-0.5 font-semibold flex items-center gap-1.5">
                {!status.available ? (
                  <span className="text-[var(--text-muted)]">Belum terhubung remote</span>
                ) : status.updateAvailable ? (
                  <>
                    <ArrowUpCircle className="w-4 h-4 text-amber-500" />
                    <span className="text-amber-600 dark:text-amber-400">
                      {status.behindCount} update tersedia
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span className="text-emerald-600 dark:text-emerald-400">
                      Sudah versi terbaru
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="p-2.5 rounded bg-[var(--bg-subtle)]">
              <div className="text-[10px] text-[var(--text-muted)]">Mode Self-Update</div>
              <div className="font-semibold mt-0.5">
                {status.selfUpdateEnabled
                  ? "Aktif (Server Production)"
                  : "Nonaktif (Mode Dev Lokal)"}
              </div>
            </div>
          </div>

          {status.reason && (
            <div className="p-2.5 rounded border border-amber-500/30 bg-amber-500/10 text-[11px]">
              {status.reason}
            </div>
          )}

          {status.pendingCommits.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Perubahan Baru di GitHub ({status.remoteCommit}):
              </div>
              <ul className="space-y-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 font-mono text-[11px]">
                {status.pendingCommits.map((c) => (
                  <li key={c.hash}>
                    <span className="text-[var(--accent-primary)]">{c.hash}</span>{" "}
                    {c.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={updating || !status.updateAvailable || !status.selfUpdateEnabled}
              onClick={() => void triggerUpdate()}
              className="px-3 py-1.5 rounded bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ArrowUpCircle className="w-3.5 h-3.5" />
              <span>{updating ? "Memulai Update..." : "Update Production Sekarang"}</span>
            </button>
            {!status.selfUpdateEnabled && (
              <span className="text-[11px] text-[var(--text-muted)]">
                Aktifkan <span className="font-mono">ENABLE_SELF_UPDATE=true</span> hanya di server production.
              </span>
            )}
          </div>

          {status.lastUpdateLog && (
            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Log Update Terakhir:
              </div>
              <pre className="p-2.5 rounded bg-slate-950 text-slate-100 text-[10px] font-mono overflow-x-auto max-h-40">
                {status.lastUpdateLog}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
