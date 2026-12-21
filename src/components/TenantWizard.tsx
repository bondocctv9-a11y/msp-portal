"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  KeyRound,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Terminal,
  XCircle,
} from "lucide-react";

export interface WizardTenantData {
  id: string;
  code: string;
  name: string;
  status: "DRAFT" | "ACTIVE" | "SUSPEND" | "TERMINATE";
  onboardingStep: number;
  legalType: "YAYASAN" | "PT" | "CV" | "KOPERASI" | "PERORANGAN" | null;
  npwp: string;
  aktaOrNib: string;
  address: string;
  city: string;
  province: string;
  mapLocation: string;
  picName: string;
  picPosition: string;
  picPhone: string;
  picEmail: string;
  contractStart: string;
  contractEnd: string;
  notes: string;
}

export interface WizardSppgRow {
  id: string;
  code: string;
  name: string;
  cluster: string;
  address: string | null;
  mapLocation: string | null;
  picName: string | null;
  picPhone: string | null;
  ispProvider: string | null;
  lanTopology: string | null;
  nvrLocalIp: string | null;
  targetCameraCount: number;
  lastSeenAt: string | null;
  goLiveAt: string | null;
  wgOk: boolean;
  wgIp: string | null;
  coveredAreasCount: number;
}

const LAN_TOPOLOGY_LABELS: Record<string, string> = {
  DIRECT_ROUTER: "Direct Router (LAN Wi-Fi Router)",
  POE_SWITCH: "PoE Switch Lokal",
  NVR_SECONDARY: "Secondary LAN Port NVR",
};

export interface WizardClientUser {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
}

function getMapsHref(val: string): string | null {
  const s = val.trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  if (/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(s)) {
    return `https://www.google.com/maps?q=${encodeURIComponent(s.replace(/\s+/g, ""))}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s)}`;
}

function TenantStatusBadge({ status }: { status: WizardTenantData["status"] }) {
  const cls: Record<WizardTenantData["status"], string> = {
    DRAFT: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
    ACTIVE: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    SUSPEND: "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30",
    TERMINATE: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  };
  return (
    <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${cls[status]}`}>
      {status}
    </span>
  );
}

function ReadOnlyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <div className="text-[11px] text-[var(--text-muted)]">{label}</div>
      <div className="text-xs font-medium text-[var(--text-primary)] break-words">
        {value.trim() || <span className="text-[var(--text-muted)] font-normal">-</span>}
      </div>
    </div>
  );
}

export function TenantWizard({
  mode,
  isSuperadmin,
  initialTenant,
  initialSppgs,
  initialUsers,
}: {
  mode: "edit" | "view";
  isSuperadmin: boolean;
  initialTenant: WizardTenantData;
  initialSppgs: WizardSppgRow[];
  initialUsers: WizardClientUser[];
}) {
  const router = useRouter();
  const isView = mode === "view";
  const canEditTenant = !isView && isSuperadmin;

  const [tenant, setTenant] = useState<WizardTenantData>(initialTenant);
  const [sppgs, setSppgs] = useState<WizardSppgRow[]>(initialSppgs);
  const [clientUsers, setClientUsers] = useState<WizardClientUser[]>(initialUsers);

  const [step, setStep] = useState<number>(
    isView ? 1 : !isSuperadmin ? 4 : initialTenant.onboardingStep || 1
  );
  const [selectedSppgId, setSelectedSppgId] = useState<string>(initialSppgs[0]?.id ?? "");

  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Add / Edit SPPG form (Step 2)
  const [sCode, setSCode] = useState("");
  const [sName, setSName] = useState("");
  const [sCluster, setSCluster] = useState("Jabodetabek");
  const [sNvrIp, setSNvrIp] = useState("192.168.1.100");
  const [sTargetCam, setSTargetCam] = useState(10);
  const [sAddress, setSAddress] = useState("");
  const [sMapLocation, setSMapLocation] = useState("");
  const [sPicName, setSPicName] = useState("");
  const [sPicPhone, setSPicPhone] = useState("");
  const [sIspProvider, setSIspProvider] = useState("");
  const [sLanTopology, setSLanTopology] = useState("DIRECT_ROUTER");
  const [editingSppgId, setEditingSppgId] = useState<string | null>(null);

  // Add Client User form (Step 3)
  const [uName, setUName] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uPassword, setUPassword] = useState("");

  // Step 4 Provisioning
  const [baseUrl, setBaseUrl] = useState("https://msp.fastkho.online");
  const [rawToken, setRawToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setBaseUrl(window.location.origin);
  }, []);

  const selectedSppg = sppgs.find((s) => s.id === selectedSppgId) ?? sppgs[0] ?? null;
  const mapsHref = getMapsHref(tenant.mapLocation);

  const saveDraft = async (nextStep?: number, silent = false) => {
    if (!canEditTenant) return true;
    setSaving(true);
    try {
      const res = await fetch("/api/onboarding/draft", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: tenant.id,
          code: tenant.code,
          name: tenant.name,
          status: tenant.status,
          onboardingStep: nextStep ?? step,
          legalType: tenant.legalType ?? "YAYASAN",
          npwp: tenant.npwp,
          aktaOrNib: tenant.aktaOrNib,
          address: tenant.address,
          city: tenant.city,
          province: tenant.province,
          mapLocation: tenant.mapLocation,
          picName: tenant.picName,
          picPosition: tenant.picPosition,
          picPhone: tenant.picPhone,
          picEmail: tenant.picEmail,
          contractStart: tenant.contractStart,
          contractEnd: tenant.contractEnd,
          notes: tenant.notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: data.error ?? "Gagal menyimpan draft." });
        return false;
      }
      setSavedAt(new Date(data.savedAt).toLocaleTimeString("id-ID"));
      if (data.tenant?.code) {
        setTenant((prev) => ({ ...prev, code: data.tenant.code, onboardingStep: nextStep ?? step }));
      }
      if (!silent) {
        setNotice({ type: "success", text: "Draft data Yayasan berhasil disimpan." });
      }
      return true;
    } finally {
      setSaving(false);
    }
  };

  const goToStep = async (targetStep: number) => {
    if (canEditTenant && targetStep !== step) {
      const ok = await saveDraft(targetStep, true);
      if (!ok) return;
    }
    setStep(targetStep);
  };

  const resetSppgForm = () => {
    setEditingSppgId(null);
    setSCode("");
    setSName("");
    setSCluster("Jabodetabek");
    setSNvrIp("192.168.1.100");
    setSTargetCam(10);
    setSAddress("");
    setSMapLocation("");
    setSPicName("");
    setSPicPhone("");
    setSIspProvider("");
    setSLanTopology("DIRECT_ROUTER");
  };

  const startEditSppg = (s: WizardSppgRow) => {
    setEditingSppgId(s.id);
    setSCode(s.code);
    setSName(s.name);
    setSCluster(s.cluster);
    setSNvrIp(s.nvrLocalIp ?? "");
    setSTargetCam(s.targetCameraCount);
    setSAddress(s.address ?? "");
    setSMapLocation(s.mapLocation ?? "");
    setSPicName(s.picName ?? "");
    setSPicPhone(s.picPhone ?? "");
    setSIspProvider(s.ispProvider ?? "");
    setSLanTopology(s.lanTopology ?? "DIRECT_ROUTER");
  };

  const handleSubmitSppg = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    if (editingSppgId) {
      const res = await fetch("/api/admin/sppgs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sppgId: editingSppgId,
          action: "update",
          name: sName,
          tenantId: tenant.id,
          cluster: sCluster,
          nvrLocalIp: sNvrIp,
          targetCameraCount: sTargetCam,
          address: sAddress,
          mapLocation: sMapLocation,
          picName: sPicName,
          picPhone: sPicPhone,
          ispProvider: sIspProvider,
          lanTopology: sLanTopology,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: data.error ?? "Gagal memperbarui unit SPPG." });
        return;
      }
      setSppgs((prev) =>
        prev.map((row) =>
          row.id === editingSppgId
            ? {
                ...row,
                name: data.sppg.name,
                cluster: data.sppg.cluster,
                address: data.sppg.address,
                mapLocation: data.sppg.mapLocation,
                picName: data.sppg.picName,
                picPhone: data.sppg.picPhone,
                ispProvider: data.sppg.ispProvider,
                lanTopology: data.sppg.lanTopology,
                nvrLocalIp: data.sppg.nvrLocalIp,
                targetCameraCount: data.sppg.targetCameraCount,
              }
            : row
        )
      );
      resetSppgForm();
      setNotice({ type: "success", text: `Unit ${data.sppg.code} berhasil diperbarui.` });
      return;
    }

    const res = await fetch("/api/admin/sppgs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: sCode,
        name: sName,
        tenantId: tenant.id,
        cluster: sCluster,
        nvrLocalIp: sNvrIp,
        targetCameraCount: sTargetCam,
        address: sAddress,
        mapLocation: sMapLocation,
        picName: sPicName,
        picPhone: sPicPhone,
        ispProvider: sIspProvider,
        lanTopology: sLanTopology,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Gagal menambah unit SPPG." });
      return;
    }
    const created: WizardSppgRow = {
      id: data.sppg.id,
      code: data.sppg.code,
      name: data.sppg.name,
      cluster: data.sppg.cluster,
      address: data.sppg.address,
      mapLocation: data.sppg.mapLocation,
      picName: data.sppg.picName,
      picPhone: data.sppg.picPhone,
      ispProvider: data.sppg.ispProvider,
      lanTopology: data.sppg.lanTopology,
      nvrLocalIp: data.sppg.nvrLocalIp,
      targetCameraCount: data.sppg.targetCameraCount,
      lastSeenAt: null,
      goLiveAt: null,
      wgOk: false,
      wgIp: null,
      coveredAreasCount: 0,
    };
    setSppgs((prev) => [...prev, created]);
    setSelectedSppgId(created.id);
    setRawToken(data.rawToken);
    resetSppgForm();
    setNotice({
      type: "success",
      text: `Unit ${created.code} ditambahkan (token siap di Tab Provisioning).`,
    });
  };

  const handleAddClientUser = async (e: React.FormEvent) => {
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
        tenantId: tenant.id,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Gagal membuat akun client." });
      return;
    }
    setClientUsers((prev) => [
      ...prev,
      { id: data.user.id, name: data.user.name, email: data.user.email, isActive: true },
    ]);
    setUName("");
    setUEmail("");
    setUPassword("");
    setNotice({ type: "success", text: `Akun client ${data.user.email} ditambahkan.` });
  };

  const generateToken = async () => {
    if (!selectedSppg) return;
    if (
      !window.confirm(
        `Generate / rotasi token telemetri untuk ${selectedSppg.code}? Token lama akan diganti.`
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
          ? {
              type: "success",
              text: `Heartbeat terdeteksi: ${new Date(match.lastSeenAt).toLocaleString("id-ID")}`,
            }
          : { type: "error", text: "Heartbeat belum masuk dari Mini PC." }
      );
    }
  };

  const handleGoLive = async () => {
    if (!selectedSppg) {
      const ok = window.confirm(
        `Promosikan Tenant ${tenant.code} (${tenant.name}) ke status ACTIVE dan pindahkan ke daftar Klien?`
      );
      if (!ok) return;
      const res = await fetch("/api/onboarding/go-live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant.id }),
      });
      if (res.ok) {
        router.push(`/tenants/${tenant.id}`);
        router.refresh();
      }
      return;
    }

    if (
      !window.confirm(
        `Tandai ${selectedSppg.code} resmi Go-Live dan aktifkan Tenant ${tenant.code} di daftar Klien?`
      )
    ) {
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
    setTenant((prev) => ({ ...prev, status: "ACTIVE" }));
    setSppgs((prev) =>
      prev.map((s) =>
        s.id === selectedSppg.id ? { ...s, goLiveAt: data.sppg.goLiveAt } : s
      )
    );
    setNotice({
      type: "success",
      text: `${selectedSppg.code} resmi Go-Live! Tenant ${tenant.code} kini tampil di daftar Klien (/tenants).`,
    });
  };

  const cleanBase = baseUrl.replace(/\/+$/, "");
  const cmd = selectedSppg
    ? `wget -qO- "${cleanBase}/api/provisioning/bootstrap" | sudo bash -s -- \\
  --sppg-id "${selectedSppg.code}" \\
  --sppg-name "${selectedSppg.name}" \\
  --yayasan "${tenant.name}" \\
  --api-url "${cleanBase}/api/telemetry" \\
  --api-token "${rawToken ?? "<KLIK_GENERATE_TOKEN>"}" \\
  --nvr-ip "${selectedSppg.nvrLocalIp ?? "192.168.1.100"}"`
    : "";

  const copyCmd = async () => {
    if (!cmd) return;
    await navigator.clipboard.writeText(cmd);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const tabs = [
    { num: 1, title: "Data Yayasan" },
    { num: 2, title: `Unit SPPG (${sppgs.length})` },
    { num: 3, title: `Akun Client (${clientUsers.length})` },
    { num: 4, title: "Provisioning" },
    { num: 5, title: "10 Area & Go-Live" },
  ];

  const picReady = Boolean(tenant.picName.trim() && tenant.picPhone.trim());

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-[var(--text-muted)]">{tenant.code}</span>
            <TenantStatusBadge status={tenant.status} />
            {!isView && savedAt && (
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                • Draft tersimpan {savedAt}
              </span>
            )}
            {!isView && saving && (
              <span className="text-[11px] text-[var(--text-muted)]">• Menyimpan...</span>
            )}
          </div>
          <h1 className="text-lg font-semibold leading-tight">{tenant.name}</h1>
          <p className="text-xs text-[var(--text-muted)]">
            {isView
              ? "Tampilan detail read-only Klien / Yayasan."
              : "Setiap berpindah tab, perubahan data otomatis tersimpan sebagai draft."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={tenant.status === "DRAFT" ? "/onboarding" : "/tenants"}
            className="px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium"
          >
            ← {tenant.status === "DRAFT" ? "Daftar Draft" : "Daftar Klien"}
          </Link>
          {isView && isSuperadmin && (
            <Link
              href={`/onboarding/${tenant.id}`}
              className="px-3 py-1.5 rounded-md bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit Data</span>
            </Link>
          )}
          {canEditTenant && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveDraft(step, false)}
              className="px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Draft</span>
            </button>
          )}
        </div>
      </div>

      {/* Consistent 5-Tab Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {tabs.map((t) => {
          const locked = !isView && !isSuperadmin && t.num < 4;
          return (
            <button
              key={t.num}
              type="button"
              disabled={locked}
              onClick={() => void goToStep(t.num)}
              className={`p-2.5 rounded-lg border text-left text-xs transition-colors ${
                step === t.num
                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white font-semibold"
                  : locked
                    ? "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 text-[var(--text-muted)] opacity-60 cursor-not-allowed"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              }`}
            >
              <div className="text-[10px] opacity-80">Tab {t.num}</div>
              <div className="truncate">{t.title}</div>
            </button>
          );
        })}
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

      {/* TAB 1: DATA YAYASAN / MITRA */}
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Card 1: Identitas Lembaga */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <h2 className="text-sm font-semibold">Identitas Lembaga</h2>
            {canEditTenant ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--text-muted)]">Kode Tenant</label>
                  <input
                    type="text"
                    value={tenant.code}
                    disabled={tenant.status !== "DRAFT"}
                    onChange={(e) => setTenant((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono disabled:opacity-60"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--text-muted)]">Bentuk Lembaga</label>
                  <select
                    value={tenant.legalType ?? "YAYASAN"}
                    onChange={(e) =>
                      setTenant((p) => ({
                        ...p,
                        legalType: e.target.value as WizardTenantData["legalType"],
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  >
                    <option value="YAYASAN">YAYASAN</option>
                    <option value="PT">PT</option>
                    <option value="CV">CV</option>
                    <option value="KOPERASI">KOPERASI</option>
                    <option value="PERORANGAN">PERORANGAN</option>
                  </select>
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[11px] text-[var(--text-muted)]">Nama Yayasan / Mitra</label>
                  <input
                    type="text"
                    value={tenant.name}
                    onChange={(e) => setTenant((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Contoh: Yayasan Gizi Nusantara"
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--text-muted)]">NPWP</label>
                  <input
                    type="text"
                    value={tenant.npwp}
                    onChange={(e) => setTenant((p) => ({ ...p, npwp: e.target.value }))}
                    placeholder="00.000.000.0-000.000"
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--text-muted)]">No. Akta / NIB</label>
                  <input
                    type="text"
                    value={tenant.aktaOrNib}
                    onChange={(e) => setTenant((p) => ({ ...p, aktaOrNib: e.target.value }))}
                    placeholder="Nomor Akta / NIB"
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono"
                  />
                </div>
                {tenant.status !== "DRAFT" && (
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[11px] text-[var(--text-muted)]">Status Kemitraan</label>
                    <select
                      value={tenant.status}
                      onChange={(e) =>
                        setTenant((p) => ({
                          ...p,
                          status: e.target.value as WizardTenantData["status"],
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    >
                      <option value="ACTIVE">ACTIVE (Beroperasi)</option>
                      <option value="SUSPEND">SUSPEND (Ditangguhkan)</option>
                      <option value="TERMINATE">TERMINATE (Berakhir)</option>
                    </select>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <ReadOnlyField label="Kode Tenant" value={tenant.code} />
                <ReadOnlyField label="Bentuk Lembaga" value={tenant.legalType ?? "YAYASAN"} />
                <div className="col-span-2">
                  <ReadOnlyField label="Nama Yayasan / Mitra" value={tenant.name} />
                </div>
                <ReadOnlyField label="NPWP" value={tenant.npwp} />
                <ReadOnlyField label="No. Akta / NIB" value={tenant.aktaOrNib} />
              </div>
            )}
          </div>

          {/* Card 2: Alamat & Map */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>Alamat &amp; Titik Lokasi</span>
            </h2>
            {canEditTenant ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[11px] text-[var(--text-muted)]">Alamat Lengkap</label>
                  <textarea
                    rows={2}
                    value={tenant.address}
                    onChange={(e) => setTenant((p) => ({ ...p, address: e.target.value }))}
                    placeholder="Jl. ..."
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--text-muted)]">Kota / Kabupaten</label>
                  <input
                    type="text"
                    value={tenant.city}
                    onChange={(e) => setTenant((p) => ({ ...p, city: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--text-muted)]">Provinsi</label>
                  <input
                    type="text"
                    value={tenant.province}
                    onChange={(e) => setTenant((p) => ({ ...p, province: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[11px] text-[var(--text-muted)]">
                    Link Google Maps atau Koordinat (lat, lng)
                  </label>
                  <input
                    type="text"
                    value={tenant.mapLocation}
                    onChange={(e) => setTenant((p) => ({ ...p, mapLocation: e.target.value }))}
                    placeholder="https://maps.google.com/... atau -6.2088, 106.8456"
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <ReadOnlyField label="Alamat Lengkap" value={tenant.address} />
                </div>
                <ReadOnlyField label="Kota / Kabupaten" value={tenant.city} />
                <ReadOnlyField label="Provinsi" value={tenant.province} />
                <div className="col-span-2 space-y-1">
                  <div className="text-[11px] text-[var(--text-muted)]">Lokasi Map</div>
                  {mapsHref ? (
                    <a
                      href={mapsHref}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-medium text-[var(--accent-primary)] hover:underline inline-flex items-center gap-1"
                    >
                      <span>{tenant.mapLocation}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <div className="text-xs text-[var(--text-muted)]">-</div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Card 3: PIC Utama */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <h2 className="text-sm font-semibold">PIC Utama Yayasan</h2>
            {canEditTenant ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--text-muted)]">Nama PIC</label>
                  <input
                    type="text"
                    value={tenant.picName}
                    onChange={(e) => setTenant((p) => ({ ...p, picName: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--text-muted)]">Jabatan</label>
                  <input
                    type="text"
                    value={tenant.picPosition}
                    onChange={(e) => setTenant((p) => ({ ...p, picPosition: e.target.value }))}
                    placeholder="Ketua / Operasional"
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--text-muted)]">No. HP / WhatsApp</label>
                  <input
                    type="text"
                    value={tenant.picPhone}
                    onChange={(e) => setTenant((p) => ({ ...p, picPhone: e.target.value }))}
                    placeholder="0812xxxxxxxx"
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--text-muted)]">Email PIC</label>
                  <input
                    type="email"
                    value={tenant.picEmail}
                    onChange={(e) => setTenant((p) => ({ ...p, picEmail: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <ReadOnlyField label="Nama PIC" value={tenant.picName} />
                <ReadOnlyField label="Jabatan" value={tenant.picPosition} />
                <ReadOnlyField label="No. HP / WhatsApp" value={tenant.picPhone} />
                <ReadOnlyField label="Email PIC" value={tenant.picEmail} />
              </div>
            )}
          </div>

          {/* Card 4: Kontrak & Catatan */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <h2 className="text-sm font-semibold">Kontrak &amp; Catatan</h2>
            {canEditTenant ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--text-muted)]">Mulai Kontrak</label>
                  <input
                    type="date"
                    value={tenant.contractStart}
                    onChange={(e) => setTenant((p) => ({ ...p, contractStart: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--text-muted)]">Akhir Kontrak</label>
                  <input
                    type="date"
                    value={tenant.contractEnd}
                    onChange={(e) => setTenant((p) => ({ ...p, contractEnd: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[11px] text-[var(--text-muted)]">Catatan Internal</label>
                  <textarea
                    rows={2}
                    value={tenant.notes}
                    onChange={(e) => setTenant((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Catatan tambahan..."
                    className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <ReadOnlyField label="Mulai Kontrak" value={tenant.contractStart} />
                <ReadOnlyField label="Akhir Kontrak" value={tenant.contractEnd} />
                <div className="col-span-2">
                  <ReadOnlyField label="Catatan Internal" value={tenant.notes} />
                </div>
              </div>
            )}
          </div>

          {canEditTenant && (
            <div className="lg:col-span-2 flex justify-end">
              <button
                type="button"
                onClick={() => void goToStep(2)}
                className="px-4 py-2 rounded-md bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium cursor-pointer"
              >
                Simpan Draft &amp; Lanjut Tab 2 (Unit SPPG) →
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: UNIT SPPG */}
      {step === 2 && (
        <div className="space-y-4">
          {canEditTenant && (
            <form
              onSubmit={handleSubmitSppg}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">
                  {editingSppgId ? `Edit Unit SPPG (${sCode})` : "Tambah Unit SPPG Baru"}
                </h2>
                {editingSppgId && (
                  <button
                    type="button"
                    onClick={resetSppgForm}
                    className="px-2.5 py-1 rounded border border-[var(--border-subtle)] text-[11px] cursor-pointer"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                {/* Seksi 1: Identitas & Lokasi */}
                <div className="space-y-2.5 p-3 rounded-md bg-[var(--bg-subtle)]/40 border border-[var(--border-subtle)]">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                    1. Identitas &amp; Lokasi
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] text-[var(--text-muted)]">Kode SPPG *</label>
                      <input
                        type="text"
                        required
                        disabled={Boolean(editingSppgId)}
                        value={sCode}
                        onChange={(e) => setSCode(e.target.value.toUpperCase())}
                        placeholder="SPPG-JKT-005"
                        className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono disabled:opacity-60"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-[var(--text-muted)]">Klaster *</label>
                      <input
                        type="text"
                        required
                        value={sCluster}
                        onChange={(e) => setSCluster(e.target.value)}
                        placeholder="Jabodetabek"
                        className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-[11px] text-[var(--text-muted)]">Nama Unit SPPG *</label>
                      <input
                        type="text"
                        required
                        value={sName}
                        onChange={(e) => setSName(e.target.value)}
                        placeholder="Contoh: SPPG Kebon Sirih"
                        className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-[11px] text-[var(--text-muted)]">Alamat Lokasi</label>
                      <input
                        type="text"
                        value={sAddress}
                        onChange={(e) => setSAddress(e.target.value)}
                        placeholder="Jl. ..."
                        className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-[11px] text-[var(--text-muted)]">
                        Link Google Maps / Koordinat (lat, lng)
                      </label>
                      <input
                        type="text"
                        value={sMapLocation}
                        onChange={(e) => setSMapLocation(e.target.value)}
                        placeholder="https://maps.google.com/... atau -6.2088, 106.8456"
                        className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono"
                      />
                    </div>
                  </div>
                </div>

                {/* Seksi 2 & 3: PIC Lokasi + Jaringan/Teknis */}
                <div className="space-y-3">
                  <div className="space-y-2.5 p-3 rounded-md bg-[var(--bg-subtle)]/40 border border-[var(--border-subtle)]">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                      2. PIC Lokasi / Kepala SPPG
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="text-[11px] text-[var(--text-muted)]">Nama Kepala SPPG</label>
                        <input
                          type="text"
                          value={sPicName}
                          onChange={(e) => setSPicName(e.target.value)}
                          placeholder="Nama lengkap"
                          className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] text-[var(--text-muted)]">No. HP / WA</label>
                        <input
                          type="text"
                          value={sPicPhone}
                          onChange={(e) => setSPicPhone(e.target.value)}
                          placeholder="0812xxxxxxxx"
                          className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2.5 p-3 rounded-md bg-[var(--bg-subtle)]/40 border border-[var(--border-subtle)]">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                      3. Jaringan &amp; Perangkat (Juknis)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="text-[11px] text-[var(--text-muted)]">IP NVR Lokal</label>
                        <input
                          type="text"
                          value={sNvrIp}
                          onChange={(e) => setSNvrIp(e.target.value)}
                          placeholder="192.168.1.100"
                          className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] text-[var(--text-muted)]">Target Kamera (Min. 10)</label>
                        <input
                          type="number"
                          min={10}
                          value={sTargetCam}
                          onChange={(e) => setSTargetCam(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] text-[var(--text-muted)]">Provider ISP</label>
                        <input
                          type="text"
                          value={sIspProvider}
                          onChange={(e) => setSIspProvider(e.target.value)}
                          placeholder="Indihome / Biznet / Iconnet"
                          className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] text-[var(--text-muted)]">Topologi LAN</label>
                        <select
                          value={sLanTopology}
                          onChange={(e) => setSLanTopology(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                        >
                          <option value="DIRECT_ROUTER">Direct Router (Wi-Fi Router)</option>
                          <option value="POE_SWITCH">PoE Switch Lokal</option>
                          <option value="NVR_SECONDARY">Secondary LAN Port NVR</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {editingSppgId ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>{editingSppgId ? "Simpan Perubahan SPPG" : "Tambah Unit SPPG"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void goToStep(3)}
                  className="px-3.5 py-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-xs font-medium cursor-pointer"
                >
                  Lanjut Tab 3 (Akun Client) →
                </button>
              </div>
            </form>
          )}

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] text-xs">
            {sppgs.length === 0 ? (
              <div className="py-8 text-center text-[var(--text-muted)]">
                Belum ada unit SPPG untuk yayasan ini.
              </div>
            ) : (
              sppgs.map((s) => {
                const sppgMap = s.mapLocation ? getMapsHref(s.mapLocation) : null;
                return (
                  <div key={s.id} className="p-3.5 flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">
                          {s.code} — {s.name}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            s.goLiveAt
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          }`}
                        >
                          {s.goLiveAt ? "GO-LIVE" : "ONBOARDING"}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {s.cluster} • NVR: <span className="font-mono">{s.nvrLocalIp ?? "-"}</span> • Target: {s.targetCameraCount} kamera • Area: {s.coveredAreasCount}/10 •{" "}
                        <span
                          className={
                            s.wgOk
                              ? "text-emerald-600 dark:text-emerald-400 font-medium"
                              : "text-[var(--text-muted)]"
                          }
                        >
                          WG: {s.wgOk ? s.wgIp ?? "ONLINE" : "OFFLINE"}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] flex flex-wrap gap-x-3 gap-y-0.5">
                        {s.picName && (
                          <span>
                            PIC: {s.picName} {s.picPhone ? `(${s.picPhone})` : ""}
                          </span>
                        )}
                        {s.ispProvider && <span>ISP: {s.ispProvider}</span>}
                        {s.lanTopology && (
                          <span>Topologi: {LAN_TOPOLOGY_LABELS[s.lanTopology] ?? s.lanTopology}</span>
                        )}
                        {sppgMap && (
                          <a
                            href={sppgMap}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[var(--accent-primary)] hover:underline inline-flex items-center gap-0.5"
                          >
                            <MapPin className="w-3 h-3" />
                            <span>Maps</span>
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {canEditTenant && (
                        <button
                          type="button"
                          onClick={() => startEditSppg(s)}
                          className="px-2 py-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSppgId(s.id);
                          void goToStep(4);
                        }}
                        className="px-2 py-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-[11px] cursor-pointer"
                      >
                        Provisioning →
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 3: AKUN CLIENT */}
      {step === 3 && (
        <div className="space-y-4">
          {canEditTenant && (
            <form
              onSubmit={handleAddClientUser}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 grid grid-cols-1 md:grid-cols-4 gap-2 text-xs"
            >
              <input
                type="text"
                required
                value={uName}
                onChange={(e) => setUName(e.target.value)}
                placeholder="Nama PIC / Kepala SPPG"
                className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="email"
                required
                value={uEmail}
                onChange={(e) => setUEmail(e.target.value)}
                placeholder="email@yayasan.id"
                className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="password"
                required
                minLength={8}
                value={uPassword}
                onChange={(e) => setUPassword(e.target.value)}
                placeholder="Password (min. 8 char)"
                className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded bg-[var(--accent-primary)] text-white font-medium cursor-pointer"
              >
                + Buat Akun Client
              </button>
            </form>
          )}

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] text-xs">
            {clientUsers.length === 0 ? (
              <div className="py-8 text-center text-[var(--text-muted)]">
                Belum ada akun client (admin_sppg).
              </div>
            ) : (
              clientUsers.map((u) => (
                <div key={u.id} className="p-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">{u.name}</div>
                    <div className="text-[11px] font-mono text-[var(--text-muted)]">{u.email}</div>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                      u.isActive
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : "bg-slate-500/15 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    {u.isActive ? "AKTIF" : "NONAKTIF"}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: PROVISIONING */}
      {step === 4 && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          {sppgs.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--text-muted)]">
              Tambahkan minimal 1 Unit SPPG di Tab 2 terlebih dahulu.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-[var(--accent-primary)]" />
                  <select
                    value={selectedSppg?.id ?? ""}
                    onChange={(e) => setSelectedSppgId(e.target.value)}
                    className="px-2.5 py-1 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  >
                    {sppgs.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                {!isView && selectedSppg && (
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

              {selectedSppg && !isView && (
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
              )}

              {selectedSppg && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--text-muted)]">
                    Heartbeat:{" "}
                    {selectedSppg.lastSeenAt
                      ? new Date(selectedSppg.lastSeenAt).toLocaleString("id-ID")
                      : "Belum ada"}
                    {" • "}
                    <span
                      className={
                        selectedSppg.wgOk
                          ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                          : "text-amber-600 dark:text-amber-400"
                      }
                    >
                      WireGuard wg0: {selectedSppg.wgOk ? `ONLINE (${selectedSppg.wgIp ?? "-"})` : "OFFLINE"}
                    </span>
                  </span>
                  <Link
                    href={`/provisioning?sppgId=${encodeURIComponent(selectedSppg.id)}`}
                    className="text-[var(--accent-primary)] hover:underline"
                  >
                    Buka Provisioning lengkap (Tailscale &amp; WireGuard wg0) →
                  </Link>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 5: 10 AREA, BAST & GO-LIVE */}
      {step === 5 && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
          <h2 className="text-sm font-semibold">
            Ringkasan Kesiapan &amp; Go-Live ({tenant.code})
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {[
              { label: "Data PIC Utama Yayasan terisi", ok: picReady },
              { label: `Unit SPPG terdaftar (${sppgs.length})`, ok: sppgs.length > 0 },
              { label: `Akun client admin_sppg (${clientUsers.length})`, ok: clientUsers.length > 0 },
              {
                label: selectedSppg
                  ? `Heartbeat ${selectedSppg.code}`
                  : "Heartbeat Mini PC",
                ok: Boolean(selectedSppg?.lastSeenAt),
              },
              {
                label: selectedSppg
                  ? `Checklist 10 Area (${selectedSppg.coveredAreasCount}/10)`
                  : "Checklist 10 Area",
                ok: (selectedSppg?.coveredAreasCount ?? 0) >= 10,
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
            {selectedSppg && (
              <Link
                href={`/compliance?sppgId=${encodeURIComponent(selectedSppg.id)}`}
                className="px-3 py-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-xs font-medium inline-flex items-center gap-1.5"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>Checklist 10 Area &amp; Cetak BAST 8 Poin</span>
              </Link>
            )}

            {!isView && tenant.status === "DRAFT" && (
              <button
                type="button"
                onClick={() => void handleGoLive()}
                className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Rocket className="w-3.5 h-3.5" />
                <span>Resmi Go-Live &amp; Pindahkan ke Klien</span>
              </button>
            )}

            {tenant.status !== "DRAFT" && (
              <TenantStatusBadge status={tenant.status} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
