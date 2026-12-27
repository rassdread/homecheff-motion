import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { geminiTrialRouteAllowed } from "@/lib/studio-gemini-trial-access";
import { requireActiveUser } from "@/server/auth/permissions";
import { plantTrialDir, runApprovedPlantLayer } from "@/server/studio/gemini-plant-layer";

export const runtime = "nodejs";
export const maxDuration = 300;

const FILES = new Set(["raw.png", "usage.json", "record.json", "composite-water.png", "objects.json"]);

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const file = new URL(request.url).searchParams.get("file");
  if (!file || !FILES.has(file)) return NextResponse.json({ ok: false }, { status: 404 });
  try {
    const bytes = await readFile(path.join(plantTrialDir(), file));
    const type = file.endsWith(".png") ? "image/png" : "application/json";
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
  const result = await runApprovedPlantLayer({
    confirmed: body?.confirmed === true,
    projectId: body?.projectId ?? "",
    message: body?.message ?? "",
    ownerEmail: user.email,
  });
  return NextResponse.json(result.body, { status: result.status });
}
