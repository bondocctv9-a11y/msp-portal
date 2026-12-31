import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const filePath = path.join(
    process.cwd(),
    "public",
    "scripts",
    "02-setup-tailscale-watchdog.sh"
  );
  if (!fs.existsSync(filePath)) {
    return NextResponse.json(
      { error: "Tailscale watchdog script not found" },
      { status: 404 }
    );
  }
  const content = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
  const isDownload = req.nextUrl.searchParams.get("download") === "1";

  return new NextResponse(content, {
    headers: {
      "Content-Type": "text/x-shellscript; charset=utf-8",
      "Cache-Control": "no-cache",
      ...(isDownload
        ? {
            "Content-Disposition":
              'attachment; filename="02-setup-tailscale-watchdog.sh"',
          }
        : {}),
    },
  });
}
