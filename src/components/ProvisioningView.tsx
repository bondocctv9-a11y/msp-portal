"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  KeyRound,
  RefreshCw,
  Shield,
  Terminal,
  XCircle,
} from "lucide-react";

export interface ProvisioningSppgRow {
  id: string;
  code: string;
  name: string;
  cluster: string;
  tenantName: string;
  nvrLocalIp: string | null;
  effectiveStatus: string;
  lastSeenAt: string | null;
  tailscaleOk: boolean;
  onvifAgentOk: boolean;
  nvrReachable: boolean;
  wgEnabled: boolean;
  wgIp: string | null;
  wgPublicKey: string | null;
}

function CopyBlock({
  id,
  cmd,
  copiedId,
  onCopy,
}: {
  id: string;
  cmd: string;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}) {
  return (
    <div className="relative">
      <pre className="p-3 pr-20 rounded bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto">
        {cmd}
      </pre>
      <button
        type="button"
        onClick={() => onCopy(id, cmd)}
        className="absolute top-2 right-2 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer"
      >
        {copiedId === id ? (
          <>
            <Check className="w-3 h-3 text-emerald-400" />
            <span>Tersalin</span>
          </>
        ) : (
          <>
            <Copy className="w-3 h-3" />
            <span>Salin</span>
          </>
        )}
      </button>
    </div>
  );
}

export function ProvisioningView({
  initialSppgs,
  initialSelectedId,
  wgServerEndpoint,
  wgServerPublicKey,
  wgSubnetCidr,
}: {
  initialSppgs: ProvisioningSppgRow[];
  initialSelectedId?: string;
  wgServerEndpoint: string;
  wgServerPublicKey: string;
  wgSubnetCidr: string;
}) {
  const defaultSppg =
    initialSppgs.find((s) => s.id === initialSelectedId) ?? initialSppgs[0];
  const [sppgs, setSppgs] = useState(initialSppgs);
  const [selectedId, setSelectedId] = useState(defaultSppg?.id ?? "");
  const [baseUrl, setBaseUrl] = useState("http://<IP-SERVER-MSP>:3001");
  const [rawToken, setRawToken] = useState<string | null>(null);
  const [tokenForSppgId, setTokenForSppgId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [loadingToken, setLoadingToken] = useState(false);
  const [savingWg, setSavingWg] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const selected = sppgs.find((s) => s.id === selectedId) ?? null;

  const [wgEnabled, setWgEnabled] = useState(initialSppgs[0]?.wgEnabled ?? false);
  const [wgIp, setWgIp] = useState(initialSppgs[0]?.wgIp ?? "10.250.0.11");
  const [wgPublicKey, setWgPublicKey] = useState(initialSppgs[0]?.wgPublicKey ?? "");

  useEffect(() => {
    setBaseUrl(window.location.origin);
  }, []);

  useEffect(() => {
    if (!selected) return;
    setWgEnabled(selected.wgEnabled);
    setWgIp(selected.wgIp ?? "10.250.0.11");
    setWgPublicKey(selected.wgPublicKey ?? "");
  }, [selectedId, selected?.wgEnabled, selected?.wgIp, selected?.wgPublicKey]);

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleGenerateToken = async () => {
    if (!selected) return;
    const confirmed = window.confirm(
      `Generate / rotasi token telemetri untuk ${selected.code} (${selected.name})?\n\nToken lama (jika ada) akan langsung tidak berlaku sampai perintah baru dijalankan di Mini PC.`
    );
    if (!confirmed) return;

    setLoadingToken(true);
    setMsg(null);
    try {
      const res = await fetch("/api/provisioning/rotate-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sppgId: selected.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: "error", text: data.error ?? "Gagal generate token." });
        return;
      }
      setRawToken(data.rawToken);
      setTokenForSppgId(selected.id);
      setMsg({
        type: "success",
        text: `Token baru untuk ${selected.code} siap digunakan. Salin perintah Langkah 3 sebelum meninggalkan halaman ini.`,
      });
    } finally {
      setLoadingToken(false);
    }
  };

  const refreshStatus = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/fleet");
      if (res.ok) {
        const data = await res.json();
        setSppgs(
          data.fleet.map(
            (f: {
              id: string;
              code: string;
              name: string;
              cluster: string;
              tenant: { name: string };
              nvrLocalIp: string | null;
              effectiveStatus: string;
              lastSeenAt: string | null;
              tailscaleOk: boolean;
              onvifAgentOk: boolean;
              nvrReachable: boolean;
            }) => ({
              id: f.id,
              code: f.code,
              name: f.name,
              cluster: f.cluster,
              tenantName: f.tenant.name,
              nvrLocalIp: f.nvrLocalIp,
              effectiveStatus: f.effectiveStatus,
              lastSeenAt: f.lastSeenAt,
              tailscaleOk: f.tailscaleOk,
              onvifAgentOk: f.onvifAgentOk,
              nvrReachable: f.nvrReachable,
              wgEnabled: Boolean(
                sppgs.find((x) => x.id === f.id)?.wgEnabled ?? false
              ),
              wgIp: sppgs.find((x) => x.id === f.id)?.wgIp ?? null,
              wgPublicKey: sppgs.find((x) => x.id === f.id)?.wgPublicKey ?? null,
            })
          )
        );
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleSaveWireGuard = async () => {
    if (!selected) return;
    setSavingWg(true);
    setMsg(null);
    try {
      const res = await fetch("/api/provisioning/wireguard", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sppgId: selected.id,
          wgEnabled,
          wgIp: wgIp.trim() || null,
          wgPublicKey: wgPublicKey.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: "error", text: data.error ?? "Gagal menyimpan konfigurasi WireGuard." });
        return;
      }
      setSppgs((prev) =>
        prev.map((row) =>
          row.id === selected.id
            ? {
                ...row,
                wgEnabled: data.sppg.wgEnabled,
                wgIp: data.sppg.wgIp,
                wgPublicKey: data.sppg.wgPublicKey,
              }
            : row
        )
      );
      setMsg({
        type: "success",
        text: `Konfigurasi WireGuard (${selected.code}) berhasil disimpan.`,
      });
    } finally {
      setSavingWg(false);
    }
  };

  const wgClientCommand = selected
    ? `# Jalankan di Mini PC Ubuntu (private key TIDAK pernah keluar dari Mini PC)
sudo apt update && sudo apt install -y wireguard
wg genkey | sudo tee /etc/wireguard/wg0.key | wg pubkey | sudo tee /etc/wireguard/wg0.pub
sudo chmod 600 /etc/wireguard/wg0.key

sudo tee /etc/wireguard/wg0.conf >/dev/null <<EOF
[Interface]
Address = ${wgIp.trim() || "10.250.0.11"}/32
PrivateKey = $(sudo cat /etc/wireguard/wg0.key)

[Peer]
PublicKey = ${wgServerPublicKey}
Endpoint = ${wgServerEndpoint}
# Hanya routing ke subnet internal MSP (TIDAK mengganggu tailscale0 BGN 10.128.*.*)
AllowedIPs = ${wgSubnetCidr}
PersistentKeepalive = 25
EOF

sudo systemctl enable --now wg-quick@wg0
echo "Salin Public Key ini ke portal:" && sudo cat /etc/wireguard/wg0.pub`
    : "";

  const wgServerPeerSnippet = selected
    ? `# Tambahkan ke /etc/wireguard/wg0.conf di Server MSP (${selected.code})
[Peer]
# ${selected.code} - ${selected.name}
PublicKey = ${wgPublicKey.trim() || "<PUBLIC_KEY_DARI_MINI_PC>"}
AllowedIPs = ${wgIp.trim() || "10.250.0.11"}/32`
    : "";

  const hasActiveToken = Boolean(
    selected && tokenForSppgId === selected.id && rawToken
  );

  const activeToken =
    selected && hasActiveToken && rawToken
      ? rawToken
      : "<KLIK_GENERATE_TOKEN_DI_ATAS>";

  const cleanBase = baseUrl.replace(/\/+$/, "");
  const wgFlags =
    wgEnabled && wgIp.trim() && wgServerPublicKey && !wgServerPublicKey.startsWith("<")
      ? ` \\\n  --wg-ip "${wgIp.trim()}" \\\n  --wg-server-pub "${wgServerPublicKey}" \\\n  --wg-endpoint "${wgServerEndpoint}" \\\n  --wg-subnet "${wgSubnetCidr}"`
      : "";

  const setupFileName = selected ? `setup-${selected.code}.sh` : "setup-SPPG.sh";

  const step1Command = `wget -qO ~/Downloads/02-setup-tailscale-watchdog.sh "${cleanBase}/api/provisioning/tailscale-watchdog" && sudo bash ~/Downloads/02-setup-tailscale-watchdog.sh`;

  const step3Command = selected
    ? `wget -qO- "${cleanBase}/api/provisioning/bootstrap" | sudo bash -s -- \\
  --sppg-id "${selected.code}" \\
  --sppg-name "${selected.name}" \\
  --yayasan "${selected.tenantName}" \\
  --api-url "${cleanBase}/api/telemetry" \\
  --api-token "${activeToken}" \\
  --nvr-ip "${selected.nvrLocalIp ?? "192.168.1.100"}"${wgFlags}`
    : "";

  const shellSingleQuote = (val: string) => `'${val.replace(/'/g, "'\\''")}'`;

  const handleDownloadSetupScript = () => {
    if (!selected || !hasActiveToken || !rawToken) return;
    const wgArgs =
      wgEnabled && wgIp.trim() && wgServerPublicKey && !wgServerPublicKey.startsWith("<")
        ? ` \\\n  --wg-ip ${shellSingleQuote(wgIp.trim())} \\\n  --wg-server-pub ${shellSingleQuote(wgServerPublicKey)} \\\n  --wg-endpoint ${shellSingleQuote(wgServerEndpoint)} \\\n  --wg-subnet ${shellSingleQuote(wgSubnetCidr)}`
        : "";

    const script = `#!/usr/bin/env bash
# ${setupFileName} — Wrapper provisioning otomatis untuk ${selected.code} (${selected.name})
# PERINGATAN: File ini berisi API_TOKEN. Script akan otomatis terhapus setelah selesai.
set -euo pipefail

if [[ \$EUID -ne 0 ]]; then
  echo "[ERROR] Jalankan dengan sudo: sudo bash \$0"
  exit 1
fi

SCRIPT_PATH="\$(readlink -f "\$0")"
TMP_BOOT="\$(mktemp /tmp/bootstrap-minipc.XXXXXX.sh)"
trap 'rm -f "\$TMP_BOOT"' EXIT

echo "[INFO] Mengunduh bootstrap-minipc.sh terbaru dari ${cleanBase}..."
wget -qO "\$TMP_BOOT" ${shellSingleQuote(`${cleanBase}/api/provisioning/bootstrap`)}

bash "\$TMP_BOOT" \\
  --sppg-id ${shellSingleQuote(selected.code)} \\
  --sppg-name ${shellSingleQuote(selected.name)} \\
  --yayasan ${shellSingleQuote(selected.tenantName)} \\
  --api-url ${shellSingleQuote(`${cleanBase}/api/telemetry`)} \\
  --api-token ${shellSingleQuote(rawToken)} \\
  --nvr-ip ${shellSingleQuote(selected.nvrLocalIp ?? "192.168.1.100")}${wgArgs}

echo "[CLEANUP] Menghapus file installer yang berisi token..."
rm -f -- "\$SCRIPT_PATH"
echo "[OK] Selesai! Pastikan Trash juga dikosongkan bila diunduh lewat browser."
`;

    const blob = new Blob([script], { type: "text/x-shellscript;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = setupFileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setMsg({
      type: "success",
      text: `File ${setupFileName} diunduh. Di Mini PC, jalankan: sudo bash ~/Downloads/${setupFileName}`,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold leading-tight flex items-center gap-2">
            <Terminal className="w-5 h-5 text-[var(--accent-primary)]" />
            <span>Provisioning Mini PC SPPG</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Alur setup lapangan &lt; 45 menit sesuai golden-image &amp; Panduan CCTV v4.3.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshStatus()}
          disabled={refreshing}
          className="px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          <span>Cek Heartbeat</span>
        </button>
      </div>

      {/* Selector SPPG & Base URL */}
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-[var(--text-secondary)]">
            Pilih Unit SPPG
          </label>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
          >
            {sppgs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name} ({s.cluster})
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-[var(--text-secondary)]">
            Base URL Server MSP (yang diakses Mini PC)
          </label>
          <input
            type="text"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono"
          />
        </div>
      </div>

      {msg && (
        <div
          className={`p-2.5 rounded-md border text-xs ${
            msg.type === "error"
              ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {msg.text}
        </div>
      )}

      {selected && (
        <>
          {/* Live Readiness Indicators */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
              <div className="text-[10px] text-[var(--text-muted)]">Status Armada</div>
              <div className="font-semibold mt-0.5">{selected.effectiveStatus}</div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs flex items-center gap-2">
              {selected.tailscaleOk ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-500" />
              )}
              <span>Tailscale VPN</span>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs flex items-center gap-2">
              {selected.onvifAgentOk ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-500" />
              )}
              <span>onvif-agent</span>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs flex items-center gap-2">
              {selected.nvrReachable ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-500" />
              )}
              <span>NVR Port 554</span>
            </div>
          </div>

          {/* 4-Step Field Provisioning */}
          <div className="space-y-3">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold">
                  Langkah 1 — Setup Tailscale VPN BGN &amp; Watchdog
                </div>
                <a
                  href="/api/provisioning/tailscale-watchdog?download=1"
                  className="px-2.5 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-[11px] font-medium inline-flex items-center gap-1"
                >
                  <Download className="w-3 h-3" />
                  <span>Download 02-setup-tailscale-watchdog.sh</span>
                </a>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Unduh langsung ke <span className="font-mono">~/Downloads/</span> agar tidak
                terkendala <span className="font-mono">pwd</span> dan prompt interaktif Site ID /
                Email Kepala SPPG tetap berjalan normal.
              </p>
              <CopyBlock
                id="step1"
                cmd={step1Command}
                copiedId={copiedId}
                onCopy={handleCopy}
              />
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
              <div className="text-xs font-semibold">
                Langkah 2 — Install onvif-agent &amp; Hapus Installer
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Salin one-time command dari portal{" "}
                <span className="font-mono">https://cctv-sipgn.bgn.go.id/sign-in</span>. Setelah
                selesai, wajib hapus file installer dan kosongkan Trash.
              </p>
              <CopyBlock
                id="step2"
                cmd="rm -f ~/Downloads/install-*.sh && sudo systemctl status onvif-agent"
                copiedId={copiedId}
                onCopy={handleCopy}
              />
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold">
                  Langkah 3 — Generate Token &amp; Aktifkan Agen Telemetri
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={loadingToken}
                    onClick={() => void handleGenerateToken()}
                    className="px-2.5 py-1 rounded border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>{loadingToken ? "Memproses..." : "Generate / Rotasi Token"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!hasActiveToken}
                    onClick={handleDownloadSetupScript}
                    title={
                      hasActiveToken
                        ? `Unduh ${setupFileName} berisi parameter & token siap pakai (auto-hapus setelah selesai)`
                        : "Klik Generate / Rotasi Token terlebih dahulu"
                    }
                    className="px-2.5 py-1 rounded bg-[var(--accent-primary)] text-white text-[11px] font-medium inline-flex items-center gap-1 hover:opacity-90 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Download className="w-3 h-3" />
                    <span>Download {setupFileName}</span>
                  </button>
                  <a
                    href="/api/provisioning/bootstrap?download=1"
                    className="px-2.5 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-[11px] font-medium inline-flex items-center gap-1"
                    title="Unduh bootstrap-minipc.sh umum tanpa token"
                  >
                    <Download className="w-3 h-3" />
                    <span>bootstrap-minipc.sh</span>
                  </a>
                </div>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                <strong>Opsi A (Copas langsung):</strong> jalankan perintah di bawah dari direktori
                mana saja (<span className="font-mono">pwd</span> bebas).{" "}
                <strong>Opsi B (Sekali download):</strong> klik{" "}
                <span className="font-mono">Download {setupFileName}</span> di Mini PC lalu
                jalankan perintah path absolut (script otomatis menghapus dirinya sendiri setelah
                selesai).
              </p>
              <CopyBlock
                id="step3"
                cmd={step3Command}
                copiedId={copiedId}
                onCopy={handleCopy}
              />
              <CopyBlock
                id="step3b"
                cmd={`sudo bash ~/Downloads/${setupFileName}`}
                copiedId={copiedId}
                onCopy={handleCopy}
              />
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>Langkah 3b — Tunnel Remote Support WireGuard MSP (wg0, Opsional)</span>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wgEnabled}
                    onChange={(e) => setWgEnabled(e.target.checked)}
                  />
                  <span>Aktifkan wg0</span>
                </label>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Terpisah dari Tailscale BGN (<span className="font-mono">tailscale0</span>{" "}
                <span className="font-mono">10.128.*.*</span>). Gunakan subnet{" "}
                <span className="font-mono">10.200.*.*</span> hanya untuk remote SSH/maintenance teknisi MSP.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={wgIp}
                  onChange={(e) => setWgIp(e.target.value)}
                  placeholder="IP wg0 (mis. 10.250.0.11)"
                  className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono"
                />
                <input
                  type="text"
                  value={wgPublicKey}
                  onChange={(e) => setWgPublicKey(e.target.value)}
                  placeholder="Public Key Mini PC (dari wg0.pub)"
                  className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono"
                />
                <button
                  type="button"
                  disabled={savingWg}
                  onClick={() => void handleSaveWireGuard()}
                  className="px-3 py-1.5 rounded bg-[var(--accent-primary)] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {savingWg ? "Menyimpan..." : "Simpan Config WireGuard"}
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                  Perintah Setup di Mini PC Ubuntu:
                </div>
                <CopyBlock
                  id="step3b-client"
                  cmd={wgClientCommand}
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                  Snippet Peer untuk Server MSP (<span className="font-mono">/etc/wireguard/wg0.conf</span>):
                </div>
                <CopyBlock
                  id="step3b-server"
                  cmd={wgServerPeerSnippet}
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold">
                  Langkah 4 — Verifikasi Siap BAST 8 Poin
                </div>
                <Link
                  href={`/compliance?sppgId=${encodeURIComponent(selected.id)}`}
                  className="text-[11px] font-medium text-[var(--accent-primary)] hover:underline inline-flex items-center gap-1"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>Buka Logbook &amp; BAST</span>
                </Link>
              </div>
              <CopyBlock
                id="step4"
                cmd="sudo bash scripts/04-post-install-verify.sh"
                copiedId={copiedId}
                onCopy={handleCopy}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
