"use client";

import { useState } from "react";
import Link from "next/link";
import { Clock, Package, Plus, RotateCcw, Wrench } from "lucide-react";

export interface TicketLoanRow {
  id: string;
  qty: number;
  dispatchedAt: string;
  returnedAt: string | null;
  poolItem: {
    id: string;
    code: string;
    name: string;
    category: string;
  };
}

export interface TicketRow {
  id: string;
  code: string;
  title: string;
  description: string;
  priority: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  status: "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "WAITING_PART" | "RESOLVED" | "CLOSED";
  slaDueAt: string;
  resolvedAt: string | null;
  resolutionNote: string | null;
  sppg: {
    id: string;
    code: string;
    name: string;
    cluster: string;
    tenantName: string;
  };
  assignedToName: string | null;
  loans?: TicketLoanRow[];
}

interface SppgOption {
  id: string;
  code: string;
  name: string;
  cluster: string;
}

interface PoolOption {
  id: string;
  code: string;
  name: string;
  cluster: string;
  availableQty: number;
}

function formatSlaCountdown(slaDueAt: string, status: TicketRow["status"]) {
  if (status === "RESOLVED" || status === "CLOSED") {
    return { label: "SLA Selesai", overdue: false, urgent: false };
  }
  const diffMs = new Date(slaDueAt).getTime() - Date.now();
  const absHours = Math.abs(diffMs) / 3600_000;
  if (diffMs < 0) {
    return { label: `Lewat ${absHours.toFixed(1)} jam`, overdue: true, urgent: true };
  }
  return {
    label: `Sisa ${absHours.toFixed(1)} jam`,
    overdue: false,
    urgent: absHours < 12,
  };
}

export function TicketsView({
  initialTickets,
  sppgOptions,
  poolOptions,
  initialSppgId,
  canManage,
  canCreate,
  canUsePools,
}: {
  initialTickets: TicketRow[];
  sppgOptions: SppgOption[];
  poolOptions: PoolOption[];
  initialSppgId?: string;
  canManage: boolean;
  canCreate: boolean;
  canUsePools: boolean;
}) {
  const defaultSppgId =
    sppgOptions.find((s) => s.id === initialSppgId)?.id ?? sppgOptions[0]?.id ?? "";
  const [tickets, setTickets] = useState<TicketRow[]>(initialTickets);
  const [pools, setPools] = useState<PoolOption[]>(poolOptions);
  const [msg, setMsg] = useState("");
  const [sppgId, setSppgId] = useState(defaultSppgId);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TicketRow["priority"]>("HIGH");
  const [selectedPool, setSelectedPool] = useState<Record<string, string>>({});

  const createTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    const res = await fetch("/api/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sppgId, title, description, priority }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error ?? "Gagal membuat tiket.");
      return;
    }
    const created: TicketRow = {
      id: data.ticket.id,
      code: data.ticket.code,
      title: data.ticket.title,
      description: data.ticket.description,
      priority: data.ticket.priority,
      status: data.ticket.status,
      slaDueAt: data.ticket.slaDueAt,
      resolvedAt: null,
      resolutionNote: null,
      sppg: {
        id: data.ticket.sppg.id,
        code: data.ticket.sppg.code,
        name: data.ticket.sppg.name,
        cluster: data.ticket.sppg.cluster,
        tenantName: data.ticket.sppg.tenant.name,
      },
      assignedToName: null,
      loans: canUsePools ? [] : undefined,
    };
    setTickets((prev) => [created, ...prev]);
    setTitle("");
    setDescription("");
    setMsg(`Tiket ${created.code} berhasil dibuat (SLA < 48 jam).`);
  };

  const updateStatus = async (ticketId: string, status: TicketRow["status"]) => {
    setMsg("");
    const note =
      status === "RESOLVED"
        ? window.prompt("Catatan penyelesaian (opsional):") ?? ""
        : undefined;
    const res = await fetch(`/api/tickets/${ticketId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, resolutionNote: note }),
    });
    if (!res.ok) {
      const data = await res.json();
      setMsg(data.error ?? "Gagal memperbarui status tiket.");
      return;
    }
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              status,
              resolutionNote: note ?? t.resolutionNote,
              resolvedAt: status === "RESOLVED" ? new Date().toISOString() : t.resolvedAt,
            }
          : t
      )
    );
  };

  const dispatchLoan = async (ticketId: string) => {
    const poolItemId = selectedPool[ticketId] || pools[0]?.id;
    if (!poolItemId) return;
    setMsg("");
    const res = await fetch(`/api/tickets/${ticketId}/loans`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ poolItemId, qty: 1 }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error ?? "Gagal dispatch unit loaner.");
      return;
    }
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId
          ? { ...t, loans: [data.loan, ...(t.loans ?? [])] }
          : t
      )
    );
    setPools((prev) =>
      prev.map((p) =>
        p.id === poolItemId ? { ...p, availableQty: Math.max(0, p.availableQty - 1) } : p
      )
    );
    setMsg(`Unit loaner ${data.loan.poolItem.code} berhasil di-dispatch.`);
  };

  const returnLoan = async (ticketId: string, loanId: string, poolItemId: string, qty: number) => {
    setMsg("");
    const res = await fetch(`/api/tickets/${ticketId}/loans`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ loanId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error ?? "Gagal mengembalikan loaner.");
      return;
    }
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              loans: (t.loans ?? []).map((l) =>
                l.id === loanId ? { ...l, returnedAt: data.loan.returnedAt } : l
              ),
            }
          : t
      )
    );
    setPools((prev) =>
      prev.map((p) =>
        p.id === poolItemId ? { ...p, availableQty: p.availableQty + qty } : p
      )
    );
    setMsg("Unit loaner dikembalikan ke Spare-Part Pool.");
  };

  const activeCount = tickets.filter((t) => !["RESOLVED", "CLOSED"].includes(t.status)).length;
  const overdueCount = tickets.filter((t) => {
    if (["RESOLVED", "CLOSED"].includes(t.status)) return false;
    return new Date(t.slaDueAt).getTime() < Date.now();
  }).length;
  const resolvedCount = tickets.filter((t) => ["RESOLVED", "CLOSED"].includes(t.status)).length;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold leading-tight flex items-center gap-2">
          <Wrench className="w-5 h-5 text-[var(--accent-primary)]" />
          <span>Ticketing Gangguan & SLA &lt; 48 Jam</span>
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Penanganan gangguan lebih cepat dari batas sanksi Kepka BGN (3x24 jam).
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Tiket Aktif</div>
          <div className="text-2xl font-bold mt-1">{activeCount}</div>
        </div>
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Lewat SLA 48 Jam</div>
          <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">
            {overdueCount}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Selesai / Closed</div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {resolvedCount}
          </div>
        </div>
      </div>

      {msg && (
        <div className="p-2.5 rounded-md border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 text-xs">
          {msg}
        </div>
      )}

      {/* Create Form */}
      {canCreate && (
        <form
          onSubmit={createTicket}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
        >
          <h2 className="text-sm font-semibold">Buat Tiket Gangguan Baru</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <select
              value={sppgId}
              onChange={(e) => setSppgId(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            >
              {sppgOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Judul gangguan (mis. Kamera 04 mati / NVR offline)"
              className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TicketRow["priority"])}
              className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            >
              <option value="CRITICAL">CRITICAL (Sistem/SIPGN mati)</option>
              <option value="HIGH">HIGH (Area kritis terganggu)</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="LOW">LOW</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Deskripsi singkat / hasil cek awal daya & kabel..."
              className="flex-1 min-w-[240px] px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded bg-[var(--accent-primary)] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Buat Tiket</span>
            </button>
          </div>
        </form>
      )}

      {/* Tickets List */}
      <div className="space-y-3">
        {tickets.length === 0 ? (
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-10 text-center text-xs text-[var(--text-muted)]">
            Belum ada tiket gangguan tercatat.
          </div>
        ) : (
          tickets.map((t) => {
            const sla = formatSlaCountdown(t.slaDueAt, t.status);
            return (
              <div
                key={t.id}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold">{t.code}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--bg-subtle)]">
                        {t.priority}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold border border-[var(--border-subtle)]">
                        {t.status}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                          sla.overdue
                            ? "text-rose-600 dark:text-rose-400"
                            : sla.urgent
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        <span>{sla.label}</span>
                      </span>
                    </div>
                    <div className="text-sm font-semibold">{t.title}</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      <Link
                        href={`/fleet/${t.sppg.id}`}
                        className="text-[var(--accent-primary)] hover:underline font-medium"
                      >
                        {t.sppg.code} — {t.sppg.name}
                      </Link>{" "}
                      ({t.sppg.cluster} • {t.sppg.tenantName})
                    </div>
                    {t.resolutionNote && (
                      <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                        Catatan: {t.resolutionNote}
                      </div>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex flex-wrap gap-1.5">
                      {t.status === "OPEN" && (
                        <button
                          type="button"
                          onClick={() => updateStatus(t.id, "IN_PROGRESS")}
                          className="px-2.5 py-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-[11px] cursor-pointer"
                        >
                          Proses
                        </button>
                      )}
                      {["OPEN", "ASSIGNED", "IN_PROGRESS"].includes(t.status) && (
                        <button
                          type="button"
                          onClick={() => updateStatus(t.id, "WAITING_PART")}
                          className="px-2.5 py-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-[11px] cursor-pointer"
                        >
                          Tunggu Part
                        </button>
                      )}
                      {!["RESOLVED", "CLOSED"].includes(t.status) && (
                        <button
                          type="button"
                          onClick={() => updateStatus(t.id, "RESOLVED")}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] cursor-pointer"
                        >
                          Selesaikan
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Loaner Spare-Part Pool Section (Internal MSP Only) */}
                {canUsePools && (
                  <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)] flex items-center gap-1">
                        <Package className="w-3.5 h-3.5" />
                        <span>Unit Loaner Spare-Part Pool</span>
                      </span>
                      {!["RESOLVED", "CLOSED"].includes(t.status) && pools.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <select
                            value={selectedPool[t.id] ?? pools[0]?.id ?? ""}
                            onChange={(e) =>
                              setSelectedPool((prev) => ({ ...prev, [t.id]: e.target.value }))
                            }
                            className="px-2 py-1 text-[11px] rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                          >
                            {pools.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.code} — {p.name} (sisa {p.availableQty})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => dispatchLoan(t.id)}
                            className="px-2.5 py-1 rounded bg-[var(--accent-primary)] text-white text-[11px] cursor-pointer"
                          >
                            Dispatch
                          </button>
                        </div>
                      )}
                    </div>

                    {(t.loans ?? []).length > 0 && (
                      <div className="space-y-1">
                        {(t.loans ?? []).map((l) => (
                          <div
                            key={l.id}
                            className="flex flex-wrap items-center justify-between gap-2 p-2 rounded bg-[var(--bg-subtle)] text-[11px]"
                          >
                            <span>
                              <span className="font-mono font-semibold">{l.poolItem.code}</span>{" "}
                              {l.poolItem.name} ×{l.qty}{" "}
                              {l.returnedAt ? (
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  (Dikembalikan)
                                </span>
                              ) : (
                                <span className="text-amber-600 dark:text-amber-400">
                                  (Sedang Dipakai)
                                </span>
                              )}
                            </span>
                            {!l.returnedAt && (
                              <button
                                type="button"
                                onClick={() =>
                                  returnLoan(t.id, l.id, l.poolItem.id, l.qty)
                                }
                                className="px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-canvas)] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Kembalikan</span>
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
