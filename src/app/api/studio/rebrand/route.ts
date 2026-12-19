import { spawn } from "node:child_process";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { customerMayDownloadClean, readStoredBrandingChoice } from "@/lib/studio-2-branding-choice";
import { prisma } from "@/lib/prisma";
import { requireActiveUser } from "@/server/auth/permissions";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";

export const maxDuration = 300;

function run(command: string, args: string[]): Promise<{ code: number; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("close", (code) => resolve({ code: code ?? 1, stderr }));
  });
}

export async function POST(request: Request) {
  try {
    assertLocalTestDatabase();
  } catch {
    return NextResponse.json({ ok: false, code: "LOCAL_DATABASE_REQUIRED" }, { status: 409 });
  }
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = (await request.json().catch(() => null)) as {
    projectId?: string;
    version?: number;
    studioCredit?: boolean;
    x?: number;
    y?: number;
  } | null;
  if (!body?.projectId || !body.version) {
    return NextResponse.json({ ok: false, code: "PROJECT_REQUIRED" }, { status: 400 });
  }
  const project = await prisma.animationProject.findFirst({
    where: { id: body.projectId, ownerId: user.id },
    include: { renderVersions: true },
  });
  const row = project?.renderVersions.find((item) => item.renderVersionNumber === body.version);
  if (!project || !row) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
  const choice = readStoredBrandingChoice(row.settingsSnapshot, project.id, row.id);
  const wantCredit = body.studioCredit !== false;
  if (!wantCredit && !customerMayDownloadClean(choice)) {
    return NextResponse.json({ ok: false, code: "CLEAN_DOWNLOAD_REQUIRES_UPGRADE", hcReserved: 0, hcConsumed: 0 }, { status: 403 });
  }
  const handoff = project.studioHandoffJson as { creativeProduction?: { versions?: Array<{ number: number; path: string; cleanPath?: string; creditPath?: string }> } } | null;
  const stored = handoff?.creativeProduction?.versions?.find((item) => item.number === body.version);
  const source = wantCredit
    ? stored?.cleanPath || stored?.path
    : stored?.cleanPath || stored?.path;
  if (!source) return NextResponse.json({ ok: false, code: "SOURCE_MISSING" }, { status: 404 });
  const info = await stat(source).catch(() => null);
  if (!info?.isFile()) return NextResponse.json({ ok: false, code: "SOURCE_MISSING" }, { status: 404 });
  const dir = path.join(process.cwd(), ".local-media", "creative", project.id, "rebrand");
  await mkdir(dir, { recursive: true });
  const dest = path.join(dir, `v${body.version}-${wantCredit ? "credit" : "clean"}.mp4`);
  const args = [
    path.join(process.cwd(), "scripts", "brand-existing-video.py"),
    "--source", source,
    "--dest", dest,
    "--credit", wantCredit ? "on" : "off",
  ];
  if (typeof body.x === "number") args.push("--x", String(Math.round(body.x)));
  if (typeof body.y === "number") args.push("--y", String(Math.round(body.y)));
  const ran = await run("python3", args);
  if (ran.code !== 0) {
    return NextResponse.json({ ok: false, code: "REBRAND_FAILED", detail: ran.stderr.slice(-300) }, { status: 500 });
  }
  return NextResponse.json({
    ok: true,
    studioCredit: wantCredit,
    path: dest,
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
    regenerate: false,
  });
}
