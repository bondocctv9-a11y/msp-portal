"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ClipboardCheck, FileText, Printer, XCircle } from "lucide-react";
import { BAST_8_POINTS, LOGBOOK_FREQUENCY_LABELS } from "@/lib/juknis";

interface SppgSummary {
  id: string;
  code: string;
  name: string;
  cluster: string;
  address: string | null;
  tenantName: string;
  nvrLocalIp: string | null;
  tailscaleIp: string | null;
  cameraActiveCount: number | null;
  nvrRetentionDays: number | null;
  speedDownMbps: number | null;
  speedUpMbps: number | null;
}

interface LogbookRow {
  id: string;
  frequency: "HARIAN" | "MINGGUAN" | "BULANAN" | "ENAM_BULAN";
  status: "PATUH" | "PERLU_TINDAK_LANJUT";
  notes: string;
  checkDate: string;
  userName: string;
}

interface AreaRow {
  areaNumber: number;
  areaName: string;
  hint: string;
  cameraCode: string;
  localIp: string;
  isOnline: boolean | null;
  lastCheckedAt: string | null;
  isCovered: boolean;
  notes: string;
}

export function ComplianceView({
  sppgOptions,
  canEdit,
  initialSelectedSppgId,
  initialTab = "LOGBOOK",
}: {
  sppgOptions: SppgSummary[];
  canEdit: boolean;
  initialSelectedSppgId?: string;
  initialTab?: "LOGBOOK" | "AREAS" | "BAST";
}) {
  const defaultId =
    sppgOptions.find((s) => s.id === initialSelectedSppgId)?.id ??
    sppgOptions[0]?.id ??
    "";
  const [selectedSppgId, setSelectedSppgId] = useState(defaultId);
  const [tab, setTab] = useState<"LOGBOOK" | "AREAS" | "BAST">(initialTab);
  const [logbooks, setLogbooks] = useState<LogbookRow[]>([]);
  const [areas, setAreas] = useState<AreaRow[]>([]);
  const [frequency, setFrequency] = useState<LogbookRow["frequency"]>("HARIAN");
  const [logStatus, setLogStatus] = useState<LogbookRow["status"]>("PATUH");
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState("");

  const sppg = sppgOptions.find((s) => s.id === selectedSppgId) ?? null;

  useEffect(() => {
    if (!selectedSppgId) return;
    void (async () => {
      const [lbRes, arRes] = await Promise.all([
        fetch(`/api/compliance/logbooks?sppgId=${encodeURIComponent(selectedSppgId)}`),
        fetch(`/api/compliance/areas?sppgId=${encodeURIComponent(selectedSppgId)}`),
      ]);
      if (lbRes.ok) {
        const data = await lbRes.json();
        setLogbooks(
          data.entries.map((e: {
            id: string;
            frequency: LogbookRow["frequency"];
            status: LogbookRow["status"];
            notes: string;
            checkDate: string;
            user?: { name: string } | null;
          }) => ({
            id: e.id,
            frequency: e.frequency,
            status: e.status,
            notes: e.notes,
            checkDate: e.checkDate,
            userName: e.user?.name ?? "-",
          }))
        );
      }
      if (arRes.ok) {
        const data = await arRes.json();
        setAreas(data.areas);
      }
    })();
  }, [selectedSppgId]);

  const submitLogbook = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    const res = await fetch("/api/compliance/logbooks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sppgId: selectedSppgId,
        frequency,
        status: logStatus,
        notes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error ?? "Gagal mencatat logbook.");
      return;
    }
    setLogbooks((prev) => [
      {
        id: data.entry.id,
        frequency: data.entry.frequency,
        status: data.entry.status,
        notes: data.entry.notes,
        checkDate: data.entry.checkDate,
        userName: data.entry.user?.name ?? "-",
      },
      ...prev,
    ]);
    setNotes("");
    setMsg("Entri logbook berhasil disimpan.");
  };

  const saveArea = async (area: AreaRow, overrideCovered?: boolean) => {
    if (!canEdit) return;
    setMsg("");
    const nextCovered = overrideCovered !== undefined ? overrideCovered : area.isCovered;
    const res = await fetch("/api/compliance/areas", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sppgId: selectedSppgId,
        areaNumber: area.areaNumber,
        cameraCode: area.cameraCode.trim().toUpperCase(),
        localIp: area.localIp.trim(),
        isCovered: nextCovered,
        notes: area.notes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error ?? `Gagal menyimpan area ${area.areaNumber}.`);
      return;
    }
    setAreas((prev) =>
      prev.map((a) =>
        a.areaNumber === area.areaNumber
          ? {
              ...a,
              cameraCode: data.area.cameraCode,
              localIp: data.area.localIp ?? "",
              isCovered: nextCovered,
            }
          : a
      )
    );
    setMsg(`Area ${area.areaNumber} (${data.area.cameraCode}) disimpan. Mini PC akan sinkron otomatis dalam ~1 menit.`);
  };

  const getHybridStatus = (a: AreaRow) => {
    if (!a.isCovered) {
      return {
        key: "UNVERIFIED" as const,
        label: "Belum Terverifikasi",
        badgeClass:
          "bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-500/25",
      };
    }
    if (a.isOnline === true) {
      return {
        key: "MONITORED" as const,
        label: "Terpantau (Online)",
        badgeClass:
          "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25",
      };
    }
    if (a.isOnline === false) {
      return {
        key: "DOWN" as const,
        label: "Gangguan (Offline)",
        badgeClass:
          "bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25",
      };
    }
    return {
      key: "PENDING_PROBE" as const,
      label: a.localIp.trim() ? "Menunggu Probe" : "Belum Set IP",
      badgeClass:
        "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25",
    };
  };

  const monitoredCount = areas.filter((a) => a.isCovered && a.isOnline === true).length;
  const downCount = areas.filter((a) => a.isCovered && a.isOnline === false).length;
  const pendingProbeCount = areas.filter((a) => a.isCovered && a.isOnline === null).length;
  const unverifiedCount = areas.filter((a) => !a.isCovered).length;
  const hasAnyProbe = areas.some((a) => a.isOnline !== null);
  const tabCount = hasAnyProbe ? monitoredCount : areas.filter((a) => a.isCovered).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div>
          <h1 className="text-lg font-semibold leading-tight flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[var(--accent-primary)]" />
            <span>Kepatuhan KPPG, Logbook & BAST 8 Poin</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Pencatatan pemeliharaan SK Tabel 6, checklist 10 area kritis, dan draf BAST siap cetak PDF.
          </p>
        </div>

        <select
          value={selectedSppgId}
          onChange={(e) => setSelectedSppgId(e.target.value)}
          className="px-3 py-1.5 text-xs rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
        >
          {sppgOptions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} — {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs">
          {(
            [
              ["LOGBOOK", "Logbook SK Tabel 6"],
              ["AREAS", `10 Area Kritis (${tabCount}/10)`],
              ["BAST", "Draf BAST 8 Poin"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 rounded font-medium cursor-pointer ${
                tab === key
                  ? "bg-[var(--accent-primary)] text-white"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "BAST" && (
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 rounded-md bg-[var(--accent-primary)] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak PDF / Print BAST</span>
          </button>
        )}
      </div>

      {msg && (
        <div className="p-2.5 rounded-md border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 text-xs print:hidden">
          {msg}
        </div>
      )}

      {/* TAB 1: LOGBOOK */}
      {tab === "LOGBOOK" && (
        <div className="space-y-4">
          {canEdit && (
            <form
              onSubmit={submitLogbook}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
            >
              <h2 className="text-sm font-semibold">Catat Pemeliharaan (SK Tabel 6)</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as LogbookRow["frequency"])}
                  className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  {Object.entries(LOGBOOK_FREQUENCY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label} ({v.pic})
                    </option>
                  ))}
                </select>
                <select
                  value={logStatus}
                  onChange={(e) => setLogStatus(e.target.value as LogbookRow["status"])}
                  className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  <option value="PATUH">PATUH / NORMAL</option>
                  <option value="PERLU_TINDAK_LANJUT">PERLU TINDAK LANJUT</option>
                </select>
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Acuan: {LOGBOOK_FREQUENCY_LABELS[frequency]?.checklist}
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  required
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Hasil pemeriksaan / tindakan pemeliharaan..."
                  className="flex-1 min-w-[240px] px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded bg-[var(--accent-primary)] text-white text-xs font-medium cursor-pointer"
                >
                  Simpan Logbook
                </button>
              </div>
            </form>
          )}

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
            {logbooks.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                Belum ada riwayat logbook untuk unit SPPG ini.
              </div>
            ) : (
              logbooks.map((e) => (
                <div key={e.id} className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] font-mono text-[10px] font-semibold">
                        {LOGBOOK_FREQUENCY_LABELS[e.frequency]?.label ?? e.frequency}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          e.status === "PATUH"
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {e.status}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {new Date(e.checkDate).toLocaleString("id-ID")} • {e.userName}
                      </span>
                    </div>
                    <div className="text-[var(--text-primary)]">{e.notes}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: 10 AREA KRITIS */}
      {tab === "AREAS" && (
        <div className="space-y-3">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 p-3 space-y-2 text-[11px] text-[var(--text-secondary)]">
            <div>
              <strong>Status Hybrid (Opsi B):</strong> klik <strong>Verifikasi Fisik</strong> 1× saat kamera terpasang sesuai Juknis (sudut &amp; label <span className="font-mono">CAM-xx</span> benar). Setelah itu status <strong>Terpantau (Online)</strong> / <strong>Gangguan (Offline)</strong> otomatis mengikuti hasil TCP probe dari Mini PC (<span className="font-mono">sppg-telemetry-agent.sh</span>, sinkron ~1 menit).
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="px-2 py-0.5 rounded-full font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                Terpantau (Online): {monitoredCount}
              </span>
              <span className="px-2 py-0.5 rounded-full font-semibold bg-rose-500/15 text-rose-600 dark:text-rose-400">
                Gangguan (Offline): {downCount}
              </span>
              <span className="px-2 py-0.5 rounded-full font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                Menunggu Probe / IP: {pendingProbeCount}
              </span>
              <span className="px-2 py-0.5 rounded-full font-semibold bg-slate-500/15 text-slate-600 dark:text-slate-300">
                Belum Terverifikasi: {unverifiedCount}
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
            {areas.map((a) => {
              const hybrid = getHybridStatus(a);
              return (
              <div
                key={a.areaNumber}
                className="p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5 flex-1 min-w-[200px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">
                      {a.areaNumber}. {a.areaName}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${hybrid.badgeClass}`}
                    >
                      {hybrid.label}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">{a.hint}</div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={a.cameraCode}
                    onChange={(e) =>
                      setAreas((prev) =>
                        prev.map((row) =>
                          row.areaNumber === a.areaNumber
                            ? { ...row, cameraCode: e.target.value.toUpperCase() }
                            : row
                        )
                      )
                    }
                    placeholder="CAM-01"
                    className="w-24 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-[11px] disabled:opacity-60"
                    title="Kode Kamera"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={a.localIp}
                    onChange={(e) =>
                      setAreas((prev) =>
                        prev.map((row) =>
                          row.areaNumber === a.areaNumber
                            ? { ...row, localIp: e.target.value }
                            : row
                        )
                      )
                    }
                    placeholder="192.168.1.xx"
                    className="w-36 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-[11px] disabled:opacity-60"
                    title="IP Lokal Kamera (opsional untuk TCP probe)"
                  />
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => void saveArea(a)}
                      className="px-2.5 py-1 rounded bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-[11px] font-medium cursor-pointer"
                    >
                      Simpan
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => void saveArea(a, !a.isCovered)}
                    title={
                      a.isCovered
                        ? "Kamera sudah diverifikasi fisik terpasang sesuai Juknis. Klik untuk membatalkan."
                        : "Centang 1× setelah kamera dipastikan terpasang di area ini sesuai Juknis (sudut & label benar)."
                    }
                    className={`px-2.5 py-1 rounded border text-[11px] font-semibold inline-flex items-center gap-1 ${
                      a.isCovered
                        ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    } ${canEdit ? "cursor-pointer" : "opacity-75"}`}
                  >
                    {a.isCovered ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Terverifikasi</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Verifikasi Fisik</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: DRAF BAST 8 POIN (PRINTABLE PDF) */}
      {tab === "BAST" && sppg && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-white text-slate-900 p-6 space-y-5 shadow-sm print:border-0 print:shadow-none print:p-0">
          <div className="text-center border-b border-slate-300 pb-3 space-y-1">
            <div className="text-xs uppercase tracking-wider text-slate-500 flex items-center justify-center gap-1">
              <FileText className="w-3.5 h-3.5" />
              <span>Berita Acara Serah Terima (BAST) — Verifikasi 8 Poin</span>
            </div>
            <h2 className="text-base font-bold">
              INSTALASI & INTEGRASI CCTV TERPUSAT SPPG (PROGRAM MBG)
            </h2>
            <div className="text-[11px] text-slate-600">
              Mengacu pada Kepka BGN Nomor 63573 Tahun 2026 & Panduan Teknis Versi 4.3
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
            <div><span className="font-semibold">Kode / Nama SPPG:</span> {sppg.code} — {sppg.name}</div>
            <div><span className="font-semibold">Yayasan / Mitra:</span> {sppg.tenantName}</div>
            <div><span className="font-semibold">Klaster / Lokasi:</span> {sppg.cluster}</div>
            <div><span className="font-semibold">Tanggal Cetak:</span> {new Date().toLocaleDateString("id-ID")}</div>
            <div><span className="font-semibold">IP NVR Lokal:</span> {sppg.nvrLocalIp ?? "-"}</div>
            <div><span className="font-semibold">IP Tailscale:</span> {sppg.tailscaleIp ?? "-"}</div>
            <div><span className="font-semibold">Kamera / Retensi:</span> {sppg.cameraActiveCount ?? "-"} unit / {sppg.nvrRetentionDays ?? "-"} hari</div>
            <div><span className="font-semibold">Uji Internet:</span> {sppg.speedDownMbps ?? "-"} / {sppg.speedUpMbps ?? "-"} Mbps</div>
          </div>

          <table className="w-full text-left border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 py-1.5 px-2 w-8 text-center">No</th>
                <th className="border border-slate-300 py-1.5 px-2">Poin Verifikasi</th>
                <th className="border border-slate-300 py-1.5 px-2 w-24 text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {BAST_8_POINTS.map((point, idx) => (
                <tr key={idx}>
                  <td className="border border-slate-300 py-1.5 px-2 text-center">{idx + 1}</td>
                  <td className="border border-slate-300 py-1.5 px-2">{point}</td>
                  <td className="border border-slate-300 py-1.5 px-2 text-center text-slate-500">
                    ☐ Ya &nbsp; ☐ Tidak
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="grid grid-cols-3 gap-6 pt-6 text-xs text-center">
            <div>
              <div className="font-semibold">Teknisi Pelaksana MSP</div>
              <div className="h-16" />
              <div className="border-t border-slate-400 pt-1">( ___________________ )</div>
            </div>
            <div>
              <div className="font-semibold">Kepala SPPG</div>
              <div className="h-16" />
              <div className="border-t border-slate-400 pt-1">( ___________________ )</div>
              <div className="text-[10px] text-slate-500">Stempel Resmi</div>
            </div>
            <div>
              <div className="font-semibold">Perwakilan Yayasan / Mitra</div>
              <div className="h-16" />
              <div className="border-t border-slate-400 pt-1">( ___________________ )</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
