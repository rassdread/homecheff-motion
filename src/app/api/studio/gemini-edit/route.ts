import { NextResponse } from "next/server";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { geminiTrialRouteAllowed } from "@/lib/studio-gemini-trial-access";
import { requireActiveUser } from "@/server/auth/permissions";
import { prepareHairMaskPreview, runApprovedHairEdit, trialDir } from "@/server/studio/gemini-masked-edit";

export const runtime = "nodejs";
export const maxDuration = 300;

const FILES = new Set(["original.png", "raw.png", "protected.png", "mask.png", "difference.png", "crop-original.png", "crop-raw.png", "crop-protected.png", "improved-mask.png", "improved-protected.png", "improved-feather.png", "crop-improved.png", "crop-feather.png", "crop-hair-context.png"]);

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const file = new URL(request.url).searchParams.get("file");
  if (!file || !FILES.has(file)) return NextResponse.json({ ok: false }, { status: 404 });
  try {
    const bytes = await readFile(path.join(trialDir(), file));
    return new NextResponse(bytes, { headers: { "Content-Type": "image/png", "Cache-Control": "no-store" } });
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
  const body = await request.json().catch(() => null) as { confirmed?: boolean; projectId?: string; message?: string; choice?: string } | null;
  if (body?.choice === "use" || body?.choice === "keep-original" || body?.choice === "propose-other") {
    await mkdir(trialDir(), { recursive: true });
    await writeFile(path.join(trialDir(), "choice.json"), JSON.stringify({ choice: body.choice, at: new Date().toISOString() }));
    return NextResponse.json({ ok: true, ordered: false });
  }
  if (body?.confirmed !== true) {
    await prepareHairMaskPreview();
    return NextResponse.json({ ok: true, prepared: true, sent: false });
  }
  const result = await runApprovedHairEdit({
    confirmed: true,
    projectId: body.projectId ?? "",
    message: body.message ?? "",
    ownerEmail: user.email,
  });
  return NextResponse.json(result.body, { status: result.status });
}
