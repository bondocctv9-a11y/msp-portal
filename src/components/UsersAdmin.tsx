"use client";

import { useState } from "react";
import { KeyRound, Plus, UserCheck, UserX, Users } from "lucide-react";

export interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: "superadmin" | "teknisi" | "admin_sppg" | "kppg";
  tenantId: string | null;
  assignedClusters: string[];
  isActive: boolean;
  tenantName: string | null;
}

interface TenantOption {
  id: string;
  code: string;
  name: string;
}

export function UsersAdmin({
  initialUsers,
  tenants,
  clusterSuggestions,
  currentUserId,
}: {
  initialUsers: AdminUserRow[];
  tenants: TenantOption[];
  clusterSuggestions: string[];
  currentUserId: string;
}) {
  const [users, setUsers] = useState(initialUsers);
  const [msg, setMsg] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AdminUserRow["role"]>("teknisi");
  const [tenantId, setTenantId] = useState(tenants[0]?.id ?? "");
  const [clustersText, setClustersText] = useState(clusterSuggestions[0] ?? "Jabodetabek");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    const assignedClusters = clustersText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        name,
        password,
        role,
        tenantId: role === "admin_sppg" ? tenantId : null,
        assignedClusters: role === "teknisi" ? assignedClusters : [],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error ?? "Gagal membuat user.");
      return;
    }

    setUsers((prev) => [
      ...prev,
      {
        id: data.user.id,
        email: data.user.email,
        name: data.user.name,
        role: data.user.role,
        tenantId: data.user.tenantId,
        assignedClusters: data.user.assignedClusters,
        isActive: data.user.isActive,
        tenantName: data.user.tenant?.name ?? null,
      },
    ]);
    setEmail("");
    setName("");
    setPassword("");
    setMsg(`Akun ${data.user.email} (${data.user.role}) berhasil ditambahkan.`);
  };

  const toggleActive = async (u: AdminUserRow) => {
    setMsg("");
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: u.id, isActive: !u.isActive }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error ?? "Gagal mengubah status user.");
      return;
    }
    setUsers((prev) =>
      prev.map((row) => (row.id === u.id ? { ...row, isActive: !u.isActive } : row))
    );
    setMsg(`Status akun ${u.email} diperbarui.`);
  };

  const resetPassword = async (u: AdminUserRow) => {
    const newPassword = window.prompt(`Masukkan password baru untuk ${u.email} (min. 8 karakter):`);
    if (!newPassword) return;
    setMsg("");
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: u.id, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error ?? "Gagal reset password.");
      return;
    }
    setMsg(`Password ${u.email} berhasil direset.`);
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold leading-tight flex items-center gap-2">
          <Users className="w-5 h-5 text-[var(--accent-primary)]" />
          <span>Manajemen User & RBAC</span>
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Kelola akses Multi-Tenant untuk MSP Pusat, Teknisi Klaster, Client Yayasan/SPPG, dan Pengawas KPPG.
        </p>
      </div>

      {msg && (
        <div className="p-2.5 rounded-md border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 text-xs">
          {msg}
        </div>
      )}

      {/* Create User Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
      >
        <h2 className="text-sm font-semibold">Tambah Akun Baru</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama Lengkap"
            className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="email@domain.local"
            className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
          />
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min. 8 karakter)"
            className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as AdminUserRow["role"])}
            className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
          >
            <option value="teknisi">teknisi (Klaster MSP)</option>
            <option value="admin_sppg">admin_sppg (Client Yayasan/Site)</option>
            <option value="kppg">kppg (Pengawas Read-Only)</option>
            <option value="superadmin">superadmin (Full Access)</option>
          </select>

          {role === "admin_sppg" && (
            <select
              value={tenantId}
              onChange={(e) => setTenantId(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} — {t.name}
                </option>
              ))}
            </select>
          )}

          {role === "teknisi" && (
            <input
              type="text"
              value={clustersText}
              onChange={(e) => setClustersText(e.target.value)}
              placeholder="Klaster (pisahkan koma: Jabodetabek, Jawa Barat)"
              className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
          )}

          <div>
            <button
              type="submit"
              className="px-3 py-1.5 rounded bg-[var(--accent-primary)] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Buat Akun</span>
            </button>
          </div>
        </div>
      </form>

      {/* Users Table */}
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] font-semibold text-[var(--text-secondary)]">
                <th className="py-2.5 px-3">Nama & Email</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">Ruang Lingkup (Scope)</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold">{u.name}</div>
                    <div className="text-[11px] font-mono text-[var(--text-muted)]">
                      {u.email}
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] font-mono text-[10px] uppercase">
                      {u.role}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-[11px] text-[var(--text-secondary)]">
                    {u.role === "superadmin" && "Seluruh sistem"}
                    {u.role === "kppg" && "Seluruh armada (Read-Only)"}
                    {u.role === "admin_sppg" && (u.tenantName ?? "Tenant belum diset")}
                    {u.role === "teknisi" &&
                      (u.assignedClusters.length > 0
                        ? `Klaster: ${u.assignedClusters.join(", ")}`
                        : "Belum ada klaster")}
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                        u.isActive
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : "bg-slate-500/15 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {u.isActive ? "AKTIF" : "NONAKTIF"}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => resetPassword(u)}
                        className="px-2 py-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        title="Reset Password"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                      {u.id !== currentUserId && (
                        <button
                          type="button"
                          onClick={() => toggleActive(u)}
                          className="px-2 py-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          {u.isActive ? (
                            <>
                              <UserX className="w-3 h-3 text-rose-500" />
                              <span>Nonaktifkan</span>
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3 h-3 text-emerald-500" />
                              <span>Aktifkan</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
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
