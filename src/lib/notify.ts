/**
 * Helper Notifikasi Alert Otomatis (WhatsApp Gateway / Telegram Bot).
 * Fail-safe: tidak pernah melempar error yang mengganggu ingestion telemetri.
 */
export async function sendAlertNotification(params: {
  title: string;
  message: string;
  severity?: "CRITICAL" | "WARNING" | "INFO";
  sppgCode?: string;
}) {
  const prefix =
    params.severity === "CRITICAL"
      ? "[CRITICAL]"
      : params.severity === "WARNING"
        ? "[WARNING]"
        : "[INFO]";
  const text = `${prefix} ${params.title}\n${params.sppgCode ? `Unit: ${params.sppgCode}\n` : ""}${params.message}`;

  const waUrl = process.env.WA_GATEWAY_URL?.trim();
  const waToken = process.env.WA_GATEWAY_TOKEN?.trim();
  const waTarget = process.env.WA_TARGET_GROUP?.trim();

  if (waUrl && waToken && waTarget) {
    try {
      await fetch(waUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${waToken}`,
        },
        body: JSON.stringify({ target: waTarget, message: text }),
        signal: AbortSignal.timeout(5000),
      });
    } catch (err) {
      console.warn("[notify:wa] Gagal kirim notifikasi WA:", err);
    }
  }

  const tgToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const tgChatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (tgToken && tgChatId) {
    try {
      await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: tgChatId, text }),
        signal: AbortSignal.timeout(5000),
      });
    } catch (err) {
      console.warn("[notify:telegram] Gagal kirim notifikasi Telegram:", err);
    }
  }

  if (!waUrl && !tgToken) {
    console.info("[notify:local]", text.replace(/\n/g, " | "));
  }
}
