"use client";

import { useState } from "react";
import { Gauge, Loader2 } from "lucide-react";

export function SpeedtestButton({
  sppgId,
  initialPending,
}: {
  sppgId: string;
  initialPending: boolean;
}) {
  const [pending, setPending] = useState(initialPending);
  const [loading, setLoading] = useState(false);

  const trigger = async () => {
    if (loading || pending) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/fleet/${encodeURIComponent(sppgId)}/speedtest`, {
        method: "POST",
      });
      if (res.ok) {
        setPending(true);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void trigger()}
      disabled={loading || pending}
      className="px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:opacity-90 text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
      title="Minta Mini PC menjalankan uji kecepatan internet pada heartbeat berikutnya (±1 menit)"
    >
      {pending || loading ? (
        <>
          <Loader2 className="w-3 h-3 animate-spin text-amber-500" />
          <span>Menunggu Mini PC...</span>
        </>
      ) : (
        <>
          <Gauge className="w-3 h-3 text-[var(--accent-primary)]" />
          <span>Uji Speedtest</span>
        </>
      )}
    </button>
  );
}
