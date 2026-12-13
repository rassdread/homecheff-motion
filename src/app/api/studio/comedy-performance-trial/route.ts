import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import {
  advanceActingProof,
  createVoiceTrial,
  prepareCheffWarningPose,
  publicTrial,
  readComparisonUrl,
  readPerformanceCatalog,
  readPerformanceTrial,
  readPoseUrl,
  startActingProof,
  storeVoiceComparison,
} from "@/server/studio/comedy-performance-trial";

export const maxDuration = 300;

/**
 * Owner-only trial. It does not change the customer comedy voice lock
 * and it does not write an export or a render version.
 */
function attachment(filename: string, contentType: string): HeadersInit {
  return {
    "Content-Type": contentType,
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "private, no-store",
  };
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const projectId = String(form.get("projectId") ?? "").trim();
    const speaker = String(form.get("speaker") ?? "").trim();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, code: "COMPARISON_FILE" }, { status: 400 });
    }
    const stored = await storeVoiceComparison({
      user,
      projectId,
      speaker,
      body: Buffer.from(await file.arrayBuffer()),
    });
    if (!stored.ok) {
      return NextResponse.json({ ok: false, code: stored.code, message: stored.message }, { status: stored.status });
    }
    return NextResponse.json({ ok: true });
  }
  const body = (await request.json().catch(() => ({}))) as {
    projectId?: string;
    action?: string;
    lineId?: string;
    modelId?: string;
    trialId?: string;
  };
  if (body.action === "pose") {
    const prepared = await prepareCheffWarningPose({
      user,
      projectId: body.projectId?.trim() ?? "",
    });
    if (!prepared.ok) {
      return NextResponse.json({ ok: false, code: prepared.code, message: prepared.message }, { status: prepared.status });
    }
    return NextResponse.json({ ok: true, pose: prepared.pose, already: prepared.already });
  }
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
  const download = url.searchParams.get("download") === "1";
  if (!projectId) {
    return NextResponse.json({ ok: false, code: "PROJECT_REQUIRED" }, { status: 400 });
  }
  if (asset === "catalog") {
    const catalog = await readPerformanceCatalog({ userId: user.id, projectId });
    if (!catalog) return NextResponse.json({ ok: false, code: "PROJECT_NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ ok: true, ...catalog });
  }
  if (asset === "compare") {
    const speaker = url.searchParams.get("speaker") === "rasta" ? "rasta" : url.searchParams.get("speaker") === "cheff" ? "cheff" : null;
    if (!speaker) return NextResponse.json({ ok: false, code: "COMPARISON_SPEAKER" }, { status: 400 });
    const source = await readComparisonUrl({ userId: user.id, projectId, speaker });
    if (!source) return NextResponse.json({ ok: false, code: "ASSET_NOT_READY" }, { status: 404 });
    const media = await fetch(source);
    if (!media.ok || !media.body) return NextResponse.json({ ok: false, code: "ASSET_FETCH_FAILED" }, { status: 502 });
    const filename = speaker === "cheff" ? "cheff-v2-v3-v4.mp4" : "rasta-v2-v3-v4.mp4";
    return new NextResponse(media.body, { headers: attachment(filename, "video/mp4") });
  }
  if (asset === "pose") {
    const source = await readPoseUrl({ userId: user.id, projectId });
    if (!source) return NextResponse.json({ ok: false, code: "ASSET_NOT_READY" }, { status: 404 });
    const media = await fetch(source);
    if (!media.ok || !media.body) return NextResponse.json({ ok: false, code: "ASSET_FETCH_FAILED" }, { status: 502 });
    return new NextResponse(media.body, { headers: attachment("cheff-warning-pose.png", "image/png") });
  }
  if (!trialId) {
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
  const contentType = media.headers.get("content-type") || (asset === "audio" || !asset ? "audio/mpeg" : "video/mp4");
  if (download && asset === "video") {
    return new NextResponse(media.body, { headers: attachment("cheff-proof.mp4", "video/mp4") });
  }
  return new NextResponse(media.body, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, no-store",
    },
  });
}
