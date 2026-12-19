"use client";

import { useState } from "react";
import { Package, Plus } from "lucide-react";

export interface PoolRow {
  id: string;
  code: string;
  name: string;
  category: string;
  cluster: string;
  totalQty: number;
  availableQty: number;
  activeLoans: Array<{
    id: string;
    qty: number;
    ticketCode: string;
    sppgCode: string;
  }>;
}

export function PoolsView({
  initialPools,
  canCreate,
}: {
  initialPools: PoolRow[];
  canCreate: boolean;
}) {
  const [pools, setPools] = useState(initialPools);
  const [msg, setMsg] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("CAMERA");
  const [cluster, setCluster] = useState("Jabodetabek");
  const [totalQty, setTotalQty] = useState(2);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    const res = await fetch("/api/pools", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, name, category, cluster, totalQty }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error ?? "Gagal menambah item pool.");
      return;
    }
    setPools((prev) => [
      ...prev,
      { ...data.item, activeLoans: [] },
    ]);
    setCode("");
    setName("");
    setMsg(`Item ${data.item.code} berhasil ditambahkan ke Spare-Part Pool.`);
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold leading-tight flex items-center gap-2">
          <Package className="w-5 h-5 text-[var(--accent-primary)]" />
          <span>Spare-Part Pool & Loaner Unit (Internal MSP)</span>
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Stok cadangan per klaster untuk menjaga SLA &lt; 48 jam. Perubahan stok saat dispatch/return bersifat atomik.
        </p>
      </div>

      {msg && (
        <div className="p-2.5 rounded-md border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 text-xs">
          {msg}
        </div>
      )}

      {canCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
        >
          <h2 className="text-sm font-semibold">Tambah Stok Spare-Part Baru</h2>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Kode (POOL-JKT-01)"
              className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama Perangkat"
              className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] md:col-span-2"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            >
              <option value="CAMERA">CAMERA</option>
              <option value="NVR">NVR</option>
              <option value="MINI_PC">MINI_PC</option>
              <option value="PSU_ADAPTOR">PSU_ADAPTOR</option>
              <option value="POE_SWITCH">POE_SWITCH</option>
              <option value="CABLE_ACCESSORY">CABLE_ACCESSORY</option>
            </select>
            <input
              type="text"
              required
              value={cluster}
              onChange={(e) => setCluster(e.target.value)}
              placeholder="Klaster"
              className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              required
              value={totalQty}
              onChange={(e) => setTotalQty(Number(e.target.value))}
              className="w-24 px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded bg-[var(--accent-primary)] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Stok</span>
            </button>
          </div>
        </form>
      )}

      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] font-semibold text-[var(--text-secondary)]">
                <th className="py-2.5 px-3">Kode & Perangkat</th>
                <th className="py-2.5 px-3">Kategori</th>
                <th className="py-2.5 px-3">Klaster</th>
                <th className="py-2.5 px-3">Tersedia / Total</th>
                <th className="py-2.5 px-3">Dipakai Tiket Aktif</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {pools.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold">{p.name}</div>
                    <div className="text-[11px] font-mono text-[var(--text-muted)]">
                      {p.code}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px]">{p.category}</td>
                  <td className="py-2.5 px-3">{p.cluster}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`font-semibold ${
                        p.availableQty > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {p.availableQty}
                    </span>{" "}
                    / {p.totalQty}
                  </td>
                  <td className="py-2.5 px-3 text-[11px] text-[var(--text-secondary)]">
                    {p.activeLoans.length === 0
                      ? "-"
                      : p.activeLoans
                          .map((l) => `${l.ticketCode} (${l.sppgCode}) ×${l.qty}`)
                          .join(", ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
