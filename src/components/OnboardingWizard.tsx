"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  KeyRound,
  RefreshCw,
  Rocket,
  Terminal,
  XCircle,
} from "lucide-react";

export interface OnboardingTenantOption {
  id: string;
  code: string;
  name: string;
  picName: string | null;
  picPhone: string | null;
  clientUserCount: number;
}

export interface OnboardingSppgRow {
  id: string;
  code: string;
  name: string;
  cluster: string;
  tenantId: string;
  tenantName: string;
  nvrLocalIp: string | null;
  lastSeenAt: string | null;
  goLiveAt: string | null;
  coveredAreasCount: number;
  clientUserCount: number;
}

export function OnboardingWizard({
  isSuperadmin,
  initialTenants,
  initialSppgs,
  initialSppgId,
  initialTenantId,
}: {
  isSuperadmin: boolean;
  initialTenants: OnboardingTenantOption[];
  initialSppgs: OnboardingSppgRow[];
  initialSppgId?: string;
  initialTenantId?: string;
}) {
  const [tenants, setTenants] = useState(initialTenants);
  const [sppgs, setSppgs] = useState(initialSppgs);

  const isEditTenantMode = Boolean(initialTenantId && isSuperadmin);
  const pendingSppgs = sppgs.filter((s) => !s.goLiveAt);
  const initialSelected =
    sppgs.find((s) => s.id === initialSppgId) ??
    (initialTenantId ? sppgs.find((s) => s.tenantId === initialTenantId) : null) ??
    pendingSppgs[0] ??
    null;

  const [step, setStep] = useState<number>(
    isEditTenantMode ? 1 : isSuperadmin ? (initialSppgId ? 4 : 1) : 4
  );
  const [selectedTenantId, setSelectedTenantId] = useState(
    initialTenantId ?? initialSelected?.tenantId ?? initialTenants[0]?.id ?? ""
  );
  const [selectedSppgId, setSelectedSppgId] = useState(initialSelected?.id ?? "");

  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Step 1: New Tenant
  const [tCode, setTCode] = useState("");
  const [tName, setTName] = useState("");
  const [tPic, setTPic] = useState("");
  const [tPhone, setTPhone] = useState("");

  // Step 2: New SPPG
  const [sCode, setSCode] = useState("");
  const [sName, setSName] = useState("");
  const [sCluster, setSCluster] = useState("Jabodetabek");
  const [sNvrIp, setSNvrIp] = useState("192.168.1.100");
  const [sAddress, setSAddress] = useState("");

  // Step 3: Client User
  const [uName, setUName] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uPassword, setUPassword] = useState("");

  // Step 4: Provisioning
  const [baseUrl, setBaseUrl] = useState("https://msp.fastkho.online");
  const [rawToken, setRawToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setBaseUrl(window.location.origin);
  }, []);

  const selectedSppg = sppgs.find((s) => s.id === selectedSppgId) ?? null;
  const selectedTenant = tenants.find((t) => t.id === selectedTenantId) ?? null;
  const tenantSppgs = sppgs.filter((s) => s.tenantId === selectedTenantId);

  // Edit existing tenant form state
  const [eName, setEName] = useState(selectedTenant?.name ?? "");
  const [ePicName, setEPicName] = useState(selectedTenant?.picName ?? "");
  const [ePicPhone, setEPicPhone] = useState(selectedTenant?.picPhone ?? "");

  useEffect(() => {
    if (!selectedTenant) return;
    setEName(selectedTenant.name);
    setEPicName(selectedTenant.picName ?? "");
    setEPicPhone(selectedTenant.picPhone ?? "");
  }, [selectedTenantId, selectedTenant?.name, selectedTenant?.picName, selectedTenant?.picPhone]);

  const updateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenantId) return;
    setNotice(null);
    const res = await fetch("/api/admin/tenants", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tenantId: selectedTenantId,
        name: eName,
        picName: ePicName,
        picPhone: ePicPhone,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Gagal memperbarui tenant." });
      return;
    }
    setTenants((prev) =>
      prev.map((t) =>
        t.id === selectedTenantId
          ? {
              ...t,
              name: data.tenant.name,
              picName: data.tenant.picName,
              picPhone: data.tenant.picPhone,
            }
          : t
      )
    );
    setSppgs((prev) =>
      prev.map((s) =>
        s.tenantId === selectedTenantId ? { ...s, tenantName: data.tenant.name } : s
      )
    );
    setNotice({
      type: "success",
      text: `Data Tenant ${data.tenant.code} berhasil diperbarui.`,
    });
    setStep(2);
  };

  const resumeSppg = (s: OnboardingSppgRow) => {
    setSelectedSppgId(s.id);
    setSelectedTenantId(s.tenantId);
    setRawToken(null);
    if (!isSuperadmin) {
      setStep(s.lastSeenAt ? 5 : 4);
    } else if (s.clientUserCount === 0) {
      setStep(3);
    } else if (!s.lastSeenAt) {
      setStep(4);
    } else {
      setStep(5);
    }
  };

  // --- Handlers ---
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
      setNotice({ type: "error", text: data.error ?? "Gagal membuat tenant." });
      return;
    }
    const created: OnboardingTenantOption = {
      id: data.tenant.id,
      code: data.tenant.code,
      name: data.tenant.name,
      picName: data.tenant.picName,
      picPhone: data.tenant.picPhone,
      clientUserCount: 0,
    };
    setTenants((prev) => [...prev, created]);
    setSelectedTenantId(created.id);
    setTCode("");
    setTName("");
    setTPic("");
    setTPhone("");
    setNotice({ type: "success", text: `Tenant ${created.code} dibuat. Lanjut ke Langkah 2.` });
    setStep(2);
  };

  const createSppg = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const res = await fetch("/api/admin/sppgs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: sCode,
        name: sName,
        tenantId: selectedTenantId,
        cluster: sCluster,
        nvrLocalIp: sNvrIp,
        address: sAddress,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Gagal membuat SPPG." });
      return;
    }
    const created: OnboardingSppgRow = {
      id: data.sppg.id,
      code: data.sppg.code,
      name: data.sppg.name,
      cluster: data.sppg.cluster,
      tenantId: data.sppg.tenantId,
      tenantName: data.sppg.tenant.name,
      nvrLocalIp: data.sppg.nvrLocalIp,
      lastSeenAt: null,
      goLiveAt: null,
      coveredAreasCount: 0,
      clientUserCount: selectedTenant?.clientUserCount ?? 0,
    };
    setSppgs((prev) => [...prev, created]);
    setSelectedSppgId(created.id);
    setRawToken(data.rawToken);
    setSCode("");
    setSName("");
    setSAddress("");
    setNotice({
      type: "success",
      text: `SPPG ${created.code} berhasil didaftarkan (token siap di Langkah 4). Lanjut ke Langkah 3.`,
    });
    setStep(3);
  };

  const createClientUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: uName,
        email: uEmail,
        password: uPassword,
        role: "admin_sppg",
        tenantId: selectedTenantId,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Gagal membuat akun client." });
      return;
    }
    setTenants((prev) =>
      prev.map((t) =>
        t.id === selectedTenantId ? { ...t, clientUserCount: t.clientUserCount + 1 } : t
      )
    );
    setSppgs((prev) =>
      prev.map((s) =>
        s.tenantId === selectedTenantId
          ? { ...s, clientUserCount: s.clientUserCount + 1 }
          : s
      )
    );
    setUName("");
    setUEmail("");
    setUPassword("");
    setNotice({
      type: "success",
      text: `Akun client ${data.user.email} dibuat. Lanjut ke Langkah 4 (Provisioning Mini PC).`,
    });
    setStep(4);
  };

  const generateToken = async () => {
    if (!selectedSppg) return;
    if (
      !window.confirm(
        `Generate / rotasi token untuk ${selectedSppg.code}? Token lama akan diganti.`
      )
    ) {
      return;
    }
    const res = await fetch("/api/provisioning/rotate-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sppgId: selectedSppg.id }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Gagal generate token." });
      return;
    }
    setRawToken(data.rawToken);
    setNotice({ type: "success", text: `Token ${selectedSppg.code} siap disalin.` });
  };

  const checkHeartbeat = async () => {
    if (!selectedSppg) return;
    const res = await fetch("/api/fleet");
    if (!res.ok) return;
    const data = await res.json();
    const match = (data.fleet as Array<{ id: string; lastSeenAt: string | null }>).find(
      (f) => f.id === selectedSppg.id
    );
    if (match) {
      setSppgs((prev) =>
        prev.map((s) => (s.id === selectedSppg.id ? { ...s, lastSeenAt: match.lastSeenAt } : s))
      );
      setNotice(
        match.lastSeenAt
          ? { type: "success", text: `Heartbeat terdeteksi! (${new Date(match.lastSeenAt).toLocaleString("id-ID")})` }
          : { type: "error", text: "Heartbeat belum masuk. Pastikan perintah di Mini PC sudah dijalankan." }
      );
    }
  };

  const markGoLive = async () => {
    if (!selectedSppg) return;
    if (!window.confirm(`Tandai ${selectedSppg.code} (${selectedSppg.name}) resmi Go-Live?`)) {
      return;
    }
    const res = await fetch("/api/onboarding/go-live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sppgId: selectedSppg.id }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Gagal menandai Go-Live." });
      return;
    }
    setSppgs((prev) =>
      prev.map((s) =>
        s.id === selectedSppg.id ? { ...s, goLiveAt: data.sppg.goLiveAt } : s
      )
    );
    setNotice({
      type: "success",
      text: `${selectedSppg.code} resmi Go-Live! Silakan lanjutkan pemantauan di Monitoring Armada.`,
    });
  };

  const cmd = selectedSppg
    ? `sudo bash scripts/03-install-telemetry-agent.sh \\
  --sppg-id "${selectedSppg.code}" \\
  --sppg-name "${selectedSppg.name}" \\
  --yayasan "${selectedSppg.tenantName}" \\
  --api-url "${baseUrl.replace(/\/+$/, "")}/api/telemetry" \\
  --api-token "${rawToken ?? "<KLIK_GENERATE_TOKEN>"}" \\
  --nvr-ip "${selectedSppg.nvrLocalIp ?? "192.168.1.100"}"`
    : "";

  const copyCmd = async () => {
    if (!cmd) return;
    await navigator.clipboard.writeText(cmd);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const stepsMeta = [
    { num: 1, title: "Yayasan / Mitra", locked: !isSuperadmin },
    { num: 2, title: "Unit SPPG", locked: !isSuperadmin },
    { num: 3, title: "Akun Client", locked: !isSuperadmin },
    { num: 4, title: "Provisioning", locked: false },
    { num: 5, title: "10 Area & Go-Live", locked: false },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold leading-tight flex items-center gap-2">
            <Rocket className="w-5 h-5 text-[var(--accent-primary)]" />
            <span>
              {isEditTenantMode && selectedTenant
                ? `Kelola Tenant: ${selectedTenant.code}`
                : "Onboarding SPPG Terpadu (Go-Live Wizard)"}
            </span>
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            {isEditTenantMode
              ? "Perbarui data Yayasan, kelola unit SPPG, akun client, provisioning, dan status Go-Live dalam 1 wizard."
              : "Alur 5 langkah dari registrasi Yayasan hingga Mini PC aktif, checklist 10 area, dan resmi Go-Live."}
          </p>
        </div>
        {isSuperadmin && (
          <Link
            href="/tenants"
            className="px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium"
          >
            ← Daftar Klien / Tenant
          </Link>
        )}
      </div>

      {/* Resume Pending Queue */}
      {pendingSppgs.length > 0 && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2">
          <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
            Lanjutkan Onboarding Belum Go-Live ({pendingSppgs.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {pendingSppgs.map((s) => {
              const active = s.id === selectedSppgId;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => resumeSppg(s)}
                  className={`px-2.5 py-1.5 rounded-md border text-[11px] cursor-pointer ${
                    active
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 font-semibold"
                      : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:opacity-90"
                  }`}
                >
                  {s.code} — {s.name}{" "}
                  <span className="text-[var(--text-muted)]">
                    ({s.lastSeenAt ? "Heartbeat OK" : "Menunggu Heartbeat"} • {s.coveredAreasCount}/10)
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Stepper Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {stepsMeta.map((m) => (
          <button
            key={m.num}
            type="button"
            disabled={m.locked}
            onClick={() => setStep(m.num)}
            className={`p-2.5 rounded-lg border text-left text-xs transition-colors ${
              step === m.num
                ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white font-semibold"
                : m.locked
                  ? "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 text-[var(--text-muted)] opacity-60 cursor-not-allowed"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            }`}
          >
            <div className="text-[10px] opacity-80">Langkah {m.num}</div>
            <div className="truncate">{m.title}</div>
          </button>
        ))}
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

      {/* STEP 1: TENANT */}
      {step === 1 && isSuperadmin && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
          {isEditTenantMode && selectedTenant ? (
            <form onSubmit={updateTenant} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">
                  Edit Data Yayasan / Mitra
                </h2>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[var(--bg-subtle)]">
                  Kode: {selectedTenant.code}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={eName}
                  onChange={(e) => setEName(e.target.value)}
                  placeholder="Nama Yayasan / Mitra"
                  className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
                <input
                  type="text"
                  value={ePicName}
                  onChange={(e) => setEPicName(e.target.value)}
                  placeholder="Nama PIC"
                  className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
                <input
                  type="text"
                  value={ePicPhone}
                  onChange={(e) => setEPicPhone(e.target.value)}
                  placeholder="No. WA PIC"
                  className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded bg-[var(--accent-primary)] text-white text-xs font-medium cursor-pointer"
                >
                  Simpan &amp; Lanjut Langkah 2 →
                </button>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-3 py-1.5 rounded border border-[var(--border-subtle)] text-xs cursor-pointer"
                >
                  Lewati Edit →
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="space-y-2">
                <h2 className="text-sm font-semibold">Pilih Yayasan / Mitra Eksisting</h2>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={selectedTenantId}
                    onChange={(e) => setSelectedTenantId(e.target.value)}
                    className="flex-1 min-w-[240px] px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  >
                    {tenants.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} — {t.name} ({t.clientUserCount} akun client)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedTenantId}
                    onClick={() => setStep(2)}
                    className="px-3 py-1.5 rounded bg-[var(--accent-primary)] text-white text-xs font-medium cursor-pointer"
                  >
                    Lanjut Langkah 2 →
                  </button>
                </div>
              </div>

              <form onSubmit={createTenant} className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                <div className="text-xs font-semibold">Atau Daftarkan Yayasan Baru</div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                  <input
                    type="text"
                    required
                    value={tCode}
                    onChange={(e) => setTCode(e.target.value)}
                    placeholder="Kode (TNT-BARU)"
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
                    placeholder="No. WA PIC"
                    className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded bg-emerald-600 text-white text-xs font-medium cursor-pointer"
                >
                  Simpan Tenant &amp; Lanjut →
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {/* STEP 2: SPPG */}
      {step === 2 && isSuperadmin && (
        <div className="space-y-3">
          {tenantSppgs.length > 0 && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
              <div className="text-xs font-semibold">
                Unit SPPG Milik {selectedTenant?.name} ({tenantSppgs.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {tenantSppgs.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => resumeSppg(s)}
                    className={`px-2.5 py-1.5 rounded border text-[11px] cursor-pointer ${
                      s.id === selectedSppgId
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 font-semibold"
                        : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]"
                    }`}
                  >
                    {s.code} — {s.name} ({s.goLiveAt ? "GO-LIVE" : "ONBOARDING"})
                  </button>
                ))}
              </div>
            </div>
          )}

          <form
            onSubmit={createSppg}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
          >
          <h2 className="text-sm font-semibold">
            Daftarkan Unit SPPG Baru ({selectedTenant?.name ?? "Pilih Tenant di Langkah 1"})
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <input
              type="text"
              value={sNvrIp}
              onChange={(e) => setSNvrIp(e.target.value)}
              placeholder="IP NVR Lokal (mis. 192.168.1.100)"
              className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <input
              type="text"
              value={sAddress}
              onChange={(e) => setSAddress(e.target.value)}
              placeholder="Alamat Lengkap (opsional)"
              className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
          </div>
          <button
            type="submit"
            disabled={!selectedTenantId}
            className="px-3 py-1.5 rounded bg-[var(--accent-primary)] text-white text-xs font-medium cursor-pointer"
          >
            Simpan SPPG &amp; Lanjut Langkah 3 →
          </button>
        </form>
        </div>
      )}

      {/* STEP 3: CLIENT USER */}
      {step === 3 && isSuperadmin && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">
              Akun Akses Client (`admin_sppg`) untuk {selectedTenant?.name ?? "-"}
            </h2>
            <button
              type="button"
              onClick={() => setStep(4)}
              className="px-2.5 py-1 rounded border border-[var(--border-subtle)] text-xs cursor-pointer"
            >
              Lewati (Sudah Ada) →
            </button>
          </div>
          <form onSubmit={createClientUser} className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <input
              type="text"
              required
              value={uName}
              onChange={(e) => setUName(e.target.value)}
              placeholder="Nama PIC / Kepala SPPG"
              className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <input
              type="email"
              required
              value={uEmail}
              onChange={(e) => setUEmail(e.target.value)}
              placeholder="email@yayasan.id"
              className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <input
              type="password"
              required
              minLength={8}
              value={uPassword}
              onChange={(e) => setUPassword(e.target.value)}
              placeholder="Password (min. 8 char)"
              className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded bg-[var(--accent-primary)] text-white text-xs font-medium cursor-pointer"
            >
              Buat Akun &amp; Lanjut →
            </button>
          </form>
        </div>
      )}

      {/* STEP 4: PROVISIONING */}
      {step === 4 && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <Terminal className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>Provisioning Mini PC: {selectedSppg ? `${selectedSppg.code} — ${selectedSppg.name}` : "Pilih SPPG"}</span>
            </h2>
            {selectedSppg && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void generateToken()}
                  className="px-2.5 py-1 rounded border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <KeyRound className="w-3 h-3" />
                  <span>Generate Token</span>
                </button>
                <button
                  type="button"
                  onClick={() => void checkHeartbeat()}
                  className="px-2.5 py-1 rounded border border-[var(--border-subtle)] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Cek Heartbeat</span>
                </button>
              </div>
            )}
          </div>

          {selectedSppg && (
            <>
              <div className="relative">
                <pre className="p-3 pr-20 rounded bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto">
                  {cmd}
                </pre>
                <button
                  type="button"
                  onClick={() => void copyCmd()}
                  className="absolute top-2 right-2 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 text-[10px] inline-flex items-center gap-1 cursor-pointer"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? "Tersalin" : "Salin"}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Link
                  href={`/provisioning?sppgId=${encodeURIComponent(selectedSppg.id)}`}
                  className="text-xs text-[var(--accent-primary)] hover:underline"
                >
                  Buka halaman Provisioning lengkap (Tailscale + WireGuard wg0) →
                </Link>
                <button
                  type="button"
                  onClick={() => setStep(5)}
                  className="px-3 py-1.5 rounded bg-[var(--accent-primary)] text-white text-xs font-medium cursor-pointer"
                >
                  Lanjut Verifikasi &amp; Go-Live →
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* STEP 5: GO-LIVE */}
      {step === 5 && selectedSppg && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
          <h2 className="text-sm font-semibold">
            Verifikasi Akhir &amp; Go-Live: {selectedSppg.code} — {selectedSppg.name}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {[
              { label: "Tenant / Yayasan terdaftar", ok: Boolean(selectedSppg.tenantId) },
              { label: "Akun client (admin_sppg) tersedia", ok: selectedSppg.clientUserCount > 0 },
              { label: "Heartbeat Mini PC masuk", ok: Boolean(selectedSppg.lastSeenAt) },
              {
                label: `Checklist 10 Area Kritis (${selectedSppg.coveredAreasCount}/10)`,
                ok: selectedSppg.coveredAreasCount >= 10,
              },
            ].map((item) => (
              <div
                key={item.label}
                className="p-2.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex items-center gap-2"
              >
                {item.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-amber-500 shrink-0" />
                )}
                <span>{item.label}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/compliance?sppgId=${encodeURIComponent(selectedSppg.id)}`}
              className="px-3 py-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-xs font-medium inline-flex items-center gap-1.5"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Checklist 10 Area &amp; Cetak BAST 8 Poin</span>
            </Link>

            {selectedSppg.goLiveAt ? (
              <span className="px-3 py-1.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                Resmi Go-Live: {new Date(selectedSppg.goLiveAt).toLocaleString("id-ID")}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void markGoLive()}
                className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Rocket className="w-3.5 h-3.5" />
                <span>Tandai Resmi Go-Live</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
