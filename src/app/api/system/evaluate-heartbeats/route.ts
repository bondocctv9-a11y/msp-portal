import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { evaluateStaleHeartbeats } from "@/lib/heartbeat";

/**
 * Endpoint evaluasi heartbeat stale.
 * Bisa dipanggil oleh superadmin atau cron lokal via header x-cron-secret.
 */
export async function POST(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const providedSecret = req.headers.get("x-cron-secret")?.trim();

  if (cronSecret && providedSecret === cronSecret) {
    const result = await evaluateStaleHeartbeats();
    return NextResponse.json({ ok: true, ...result });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "superadmin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const result = await evaluateStaleHeartbeats();
  return NextResponse.json({ ok: true, ...result });
}
