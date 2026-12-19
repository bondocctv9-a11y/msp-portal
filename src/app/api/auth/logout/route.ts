import { NextRequest, NextResponse } from "next/server";
import {
  deleteCurrentSession,
  getCurrentUser,
  recordAuditLog,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (user) {
    await recordAuditLog({
      userId: user.id,
      action: "AUTH_LOGOUT",
      targetType: "User",
      targetId: user.id,
      ipAddress: req.headers.get("x-forwarded-for") ?? "127.0.0.1",
    });
  }

  await deleteCurrentSession();

  const response = NextResponse.json({ ok: true });
  response.cookies.delete(SESSION_COOKIE_NAME);
  return response;
}
