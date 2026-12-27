import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { geminiTrialRouteAllowed } from "@/lib/studio-gemini-trial-access";
import { requireActiveUser } from "@/server/auth/permissions";
import { openingRepairDir, runApprovedOpeningRepair } from "@/server/studio/gemini-opening-repair";

export const runtime = "nodejs";
export const maxDuration = 300;

const FILES = new Set([
  "scene.png",
  "usage.json",
  "record.json",
  "references.json",
  "composition-sketch.png",
  "count-check.png",
  "height-check.png",
  "references/rasta-identity.jpg",
  "references/rasta-face.jpg",
  "references/cheff-identity.jpg",
  "references/cheff-light.jpg",
  "references/garden-environment.jpg",
]);

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const file = new URL(request.url).searchParams.get("file");
  if (!file || !FILES.has(file)) return NextResponse.json({ ok: false }, { status: 404 });
  try {
    const bytes = await readFile(path.join(openingRepairDir(), file));
    const type = file.endsWith(".png") ? "image/png" : file.endsWith(".jpg") ? "image/jpeg" : "application/json";
    return new NextResponse(bytes, { headers: { "Content-Type": type, "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, code: "NOT_READY" }, { status: 404 });
  }
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  if (!geminiTrialRouteAllowed(user.email)) {
    return NextResponse.json({ ok: false, code: "UNAVAILABLE", sent: false, providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status: 403 });
  }
  const body = await request.json().catch(() => null) as { confirmed?: boolean; projectId?: string; message?: string } | null;
  const result = await runApprovedOpeningRepair({
    confirmed: body?.confirmed === true,
    projectId: body?.projectId ?? "",
    message: body?.message ?? "",
    ownerEmail: user.email,
  });
  return NextResponse.json(result.body, { status: result.status });
}
