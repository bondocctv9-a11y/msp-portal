import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, recordAuditLog } from "@/lib/auth";

const execFileAsync = promisify(execFile);

function getBranch(): string {
  const raw = process.env.GITHUB_BRANCH?.trim() || "main";
  return /^[a-zA-Z0-9._/-]+$/.test(raw) ? raw : "main";
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "superadmin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const branch = getBranch();
  const selfUpdateEnabled = process.env.ENABLE_SELF_UPDATE === "true";

  try {
    const { stdout: currentHash } = await execFileAsync("git", ["rev-parse", "--short", "HEAD"]);
    const { stdout: currentSubject } = await execFileAsync("git", ["log", "-1", "--pretty=%s"]);

    let hasRemote = true;
    try {
      await execFileAsync("git", ["remote", "get-url", "origin"]);
    } catch {
      hasRemote = false;
    }

    if (!hasRemote) {
      return NextResponse.json({
        available: false,
        reason: "Remote GitHub (origin) belum dikonfigurasi pada repo ini.",
        branch,
        currentCommit: currentHash.trim(),
        currentMessage: currentSubject.trim(),
        behindCount: 0,
        pendingCommits: [],
        selfUpdateEnabled,
      });
    }

    await execFileAsync("git", ["fetch", "origin", branch, "--quiet"], {
      timeout: 15_000,
    });

    const { stdout: remoteHash } = await execFileAsync("git", [
      "rev-parse",
      "--short",
      `origin/${branch}`,
    ]);
    const { stdout: behindRaw } = await execFileAsync("git", [
      "rev-list",
      "--count",
      `HEAD..origin/${branch}`,
    ]);
    const behindCount = Number(behindRaw.trim()) || 0;

    let pendingCommits: Array<{ hash: string; message: string }> = [];
    if (behindCount > 0) {
      const { stdout: logRaw } = await execFileAsync("git", [
        "log",
        `HEAD..origin/${branch}`,
        "--pretty=%h|%s",
        "-n",
        "10",
      ]);
      pendingCommits = logRaw
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((line) => {
          const [hash, ...rest] = line.split("|");
          return { hash: hash ?? "", message: rest.join("|") };
        });
    }

    // Baca 20 baris terakhir update.log jika ada
    const logPath = path.join(process.cwd(), "update.log");
    const lastUpdateLog = fs.existsSync(logPath)
      ? fs.readFileSync(logPath, "utf8").trim().split("\n").slice(-20).join("\n")
      : "";

    return NextResponse.json({
      available: true,
      branch,
      currentCommit: currentHash.trim(),
      currentMessage: currentSubject.trim(),
      remoteCommit: remoteHash.trim(),
      behindCount,
      updateAvailable: behindCount > 0,
      pendingCommits,
      selfUpdateEnabled,
      lastUpdateLog,
    });
  } catch (err) {
    return NextResponse.json({
      available: false,
      reason:
        err instanceof Error
          ? `Tidak dapat memeriksa GitHub: ${err.message}`
          : "Tidak dapat memeriksa update GitHub.",
      branch,
      behindCount: 0,
      pendingCommits: [],
      selfUpdateEnabled,
    });
  }
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "superadmin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  if (body?.confirm !== true) {
    return NextResponse.json(
      { error: "Konfirmasi eksplisit (confirm: true) diperlukan." },
      { status: 400 }
    );
  }

  if (process.env.ENABLE_SELF_UPDATE !== "true") {
    return NextResponse.json(
      {
        error:
          "Self-update dinonaktifkan di environment ini (set ENABLE_SELF_UPDATE=true hanya di server production Linux).",
      },
      { status: 403 }
    );
  }

  const scriptPath = path.join(process.cwd(), "scripts", "update-production.sh");
  if (!fs.existsSync(scriptPath)) {
    return NextResponse.json(
      { error: "Skrip scripts/update-production.sh tidak ditemukan." },
      { status: 404 }
    );
  }

  await recordAuditLog({
    userId: user.id,
    action: "SYSTEM_UPDATE_TRIGGERED",
    targetType: "System",
    targetId: getBranch(),
    metadata: { branch: getBranch() },
  });

  // Jalankan update secara detached agar tidak terputus saat service di-restart
  const child = spawn("bash", [scriptPath], {
    cwd: process.cwd(),
    detached: true,
    stdio: "ignore",
  });
  child.unref();

  return NextResponse.json({
    ok: true,
    message:
      "Proses update production telah dimulai di latar belakang. Server akan restart otomatis dalam ~30–90 detik.",
  });
}
