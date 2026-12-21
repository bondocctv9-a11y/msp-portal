import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const filePath = path.join(process.cwd(), "public", "scripts", "sppg-telemetry-agent.sh");
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: "Agent script not found" }, { status: 404 });
  }

  const content = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
  const sha256 = crypto.createHash("sha256").update(content, "utf8").digest("hex");

  if (req.nextUrl.searchParams.get("format") === "meta") {
    return NextResponse.json(
      { ok: true, sha256, size: Buffer.byteLength(content, "utf8") },
      { headers: { "Cache-Control": "no-cache" } }
    );
  }

  return new NextResponse(content, {
    headers: {
      "Content-Type": "text/x-shellscript; charset=utf-8",
      "Cache-Control": "no-cache",
      "X-Agent-SHA256": sha256,
    },
  });
}
