import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import {
  advanceActingProof,
  createVoiceTrial,
  publicTrial,
  readPerformanceTrial,
  startActingProof,
} from "@/server/studio/comedy-performance-trial";

export const maxDuration = 300;

/**
 * Owner-only trial. It does not change the customer comedy voice lock
 * and it does not write an export or a render version.
 */
export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = (await request.json().catch(() => ({}))) as {
    projectId?: string;
    action?: string;
    lineId?: string;
    modelId?: string;
    trialId?: string;
  };
  const projectId = body.projectId?.trim() ?? "";
  if (!projectId) {
    return NextResponse.json({ ok: false, code: "PROJECT_REQUIRED" }, { status: 400 });
  }
  if (body.action === "proof") {
    const started = await startActingProof({
      user,
      projectId,
      trialId: body.trialId?.trim() ?? "",
    });
    if (!started.ok) {
      return NextResponse.json({ ok: false, code: started.code, message: started.message }, { status: started.status });
    }
    return NextResponse.json({ ok: true, proof: started.proof });
  }
  const created = await createVoiceTrial({
    user,
    projectId,
    lineId: body.lineId?.trim() ?? "",
    modelId: body.modelId?.trim() ?? "",
  });
  if (!created.ok) {
    return NextResponse.json({ ok: false, code: created.code, message: created.message }, { status: created.status });
  }
  return NextResponse.json({ ok: true, trial: publicTrial(created.trial) });
}

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const url = new URL(request.url);
  const projectId = url.searchParams.get("projectId")?.trim() ?? "";
  const trialId = url.searchParams.get("trialId")?.trim() ?? "";
  const asset = url.searchParams.get("asset");
  if (!projectId || !trialId) {
    return NextResponse.json({ ok: false, code: "TRIAL_REQUIRED" }, { status: 400 });
  }
  if (asset === "status") {
    const advanced = await advanceActingProof({ user, projectId, trialId });
    if (!advanced.ok) {
      return NextResponse.json({ ok: false, code: advanced.code, message: advanced.message }, { status: advanced.status });
    }
    const trial = await readPerformanceTrial({ userId: user.id, projectId, trialId });
    return NextResponse.json({ ok: true, trial: trial ? publicTrial(trial) : null, proof: advanced.proof });
  }
  const trial = await readPerformanceTrial({ userId: user.id, projectId, trialId });
  if (!trial) return NextResponse.json({ ok: false, code: "TRIAL_NOT_FOUND" }, { status: 404 });
  const source = asset === "video"
    ? trial.proof?.proofUrl
    : asset === "motion"
      ? trial.proof?.motionUrl
      : trial.audioUrl;
  if (!source) return NextResponse.json({ ok: false, code: "ASSET_NOT_READY" }, { status: 404 });
  const media = await fetch(source);
  if (!media.ok || !media.body) {
    return NextResponse.json({ ok: false, code: "ASSET_FETCH_FAILED" }, { status: 502 });
  }
  return new NextResponse(media.body, {
    headers: {
      "Content-Type": media.headers.get("content-type") || (asset === "audio" || !asset ? "audio/mpeg" : "video/mp4"),
      "Cache-Control": "private, no-store",
    },
  });
}
