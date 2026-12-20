import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export async function GET() {
  const filePath = path.join(process.cwd(), "public", "scripts", "bootstrap-minipc.sh");
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: "Bootstrap script not found" }, { status: 404 });
  }
  const content = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
  return new NextResponse(content, {
    headers: {
      "Content-Type": "text/x-shellscript; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}
