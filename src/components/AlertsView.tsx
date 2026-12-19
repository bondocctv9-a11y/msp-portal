"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Wrench } from "lucide-react";

export interface AlertItem {
  id: string;
  severity: "CRITICAL" | "WARNING";
  category: string;
  message: string;
  isResolved: boolean;
  createdAt: string;
  resolvedAt: string | null;
  sppg: {
    id: string;
    code: string;
    name: string;
    cluster: string;
    tenantName: string;
  };
}

export function AlertsView({
  initialAlerts,
  canResolve,
}: {
  initialAlerts: AlertItem[];
  canResolve: boolean;
}) {
  const router = useRouter();
  const [alerts, setAlerts] = useState(initialAlerts);
  const [filter, setFilter] = useState<"OPEN" | "ALL">("OPEN");

  const visible = alerts.filter((a) => (filter === "OPEN" ? !a.isResolved : true));

  const escalateToTicket = async (a: AlertItem) => {
    const res = await fetch("/api/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sppgId: a.sppg.id,
        alertId: a.id,
        title: `[${a.category}] ${a.sppg.name}`,
        description: a.message,
        priority: a.severity === "CRITICAL" ? "CRITICAL" : "HIGH",
      }),
    });
    if (res.ok) {
      router.push("/tickets");
      router.refresh();
    }
  };

  const handleResolve = async (alertId: string) => {
    const res = await fetch("/api/alerts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ alertId }),
    });
    if (res.ok) {
      setAlerts((prev) =>
        prev.map((a) =>
          a.id === alertId
            ? { ...a, isResolved: true, resolvedAt: new Date().toISOString() }
            : a
        )
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold leading-tight">
            Peringatan Anomali & SLA Armada
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Peringatan otomatis dari evaluator telemetri. Otomatis selesai saat Mini PC kembali patuh.
          </p>
        </div>

        <div className="flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setFilter("OPEN")}
            className={`px-3 py-1 rounded cursor-pointer ${
              filter === "OPEN"
                ? "bg-[var(--accent-primary)] text-white"
                : "text-[var(--text-secondary)]"
            }`}
          >
            Aktif
          </button>
          <button
            type="button"
            onClick={() => setFilter("ALL")}
            className={`px-3 py-1 rounded cursor-pointer ${
              filter === "ALL"
                ? "bg-[var(--accent-primary)] text-white"
                : "text-[var(--text-secondary)]"
            }`}
          >
            Semua Riwayat
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
        {visible.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--text-muted)]">
            Tidak ada peringatan {filter === "OPEN" ? "aktif" : ""} saat ini.
          </div>
        ) : (
          visible.map((a) => (
            <div
              key={a.id}
              className="p-3.5 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                      a.isResolved
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : a.severity === "CRITICAL"
                          ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                          : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {a.isResolved ? "RESOLVED" : a.severity}
                  </span>
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">
                    {a.category}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    • {new Date(a.createdAt).toLocaleString("id-ID")}
                  </span>
                </div>

                <div className="text-xs font-medium">{a.message}</div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  <Link
                    href={`/fleet/${a.sppg.id}`}
                    className="text-[var(--accent-primary)] hover:underline font-semibold"
                  >
                    {a.sppg.code} — {a.sppg.name}
                  </Link>{" "}
                  ({a.sppg.cluster} • {a.sppg.tenantName})
                </div>
              </div>

              {!a.isResolved && canResolve && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => escalateToTicket(a)}
                    className="px-2.5 py-1.5 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--accent-primary)]/10 hover:text-[var(--accent-primary)] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Eskalasi Tiket</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolve(a.id)}
                    className="px-2.5 py-1.5 rounded-md border border-[var(--border-subtle)] hover:bg-emerald-500/10 hover:text-emerald-600 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Tandai Selesai</span>
                  </button>
                </div>
              )}
              {!a.isResolved && !canResolve && (
                <AlertTriangle className="w-4 h-4 text-amber-500" />
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
