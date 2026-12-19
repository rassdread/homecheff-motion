import { NextResponse } from "next/server";
import { planLocalEdit, type CustomerMediaFacts } from "@/lib/studio-customer-edit";
import { stat } from "node:fs/promises";
import path from "node:path";
import { emptyDraft, recordedSpeechDrift, voiceTakeLine } from "@/lib/studio-2-customer-draft";
import { quoteBrandingChoice } from "@/lib/studio-2-branding-choice";
import { requireActiveUser } from "@/server/auth/permissions";
import { assertLocalTestDatabase, commitCustomerRevision } from "@/server/studio/customer-local-revision";
import { prisma } from "@/lib/prisma";

export const maxDuration = 300;

function numberIn(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === "number" ? value : fallback;
  return Math.min(max, Math.max(min, parsed));
}

export async function POST(request: Request) {
  try {
    assertLocalTestDatabase();
  } catch {
    return NextResponse.json({ ok: false, code: "LOCAL_DATABASE_REQUIRED" }, { status: 409 });
  }
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.projectId !== "string") {
    return NextResponse.json({ ok: false, code: "PROJECT_REQUIRED" }, { status: 400 });
  }
  const project = await prisma.animationProject.findFirst({
    where: { id: body.projectId, ownerId: user.id },
    select: { studioHandoffJson: true },
  });
  if (!project) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
  const layers = (project.studioHandoffJson as { creativeProduction?: { customerLayers?: Record<string, unknown> } } | null)?.creativeProduction?.customerLayers ?? {};
  const draft = {
    ...emptyDraft(body.projectId, typeof body.versionId === "string" ? body.versionId : null, null),
    subtitle: typeof body.subtitle === "string" ? body.subtitle : "",
    spoken: typeof body.spoken === "string" ? body.spoken : "",
    onscreen: typeof body.onscreen === "string" ? body.onscreen : "",
    website: typeof body.website === "string" ? body.website : "",
    baselineSpoken: typeof layers.spoken === "string" ? layers.spoken : "",
    baselineSubtitle: typeof layers.subtitle === "string" ? layers.subtitle : "",
    musicVolume: numberIn(body.musicVolume, 1, 0, 1),
  };
  const instruction = typeof body.instruction === "string" ? body.instruction : "";
  const media: CustomerMediaFacts = {
    separateAudio: layers.separateAudio === true,
    bakedText: layers.bakedText === true,
    hasMusicStem: typeof layers.musicPath === "string" && layers.musicPath.length > 0,
    hasVoiceStem: typeof layers.voicePath === "string" && layers.voicePath.length > 0,
    hasPicture: typeof layers.picturePath === "string" && layers.picturePath.length > 0,
  };
  const plan = planLocalEdit(draft, instruction, media);
  const promo = quoteBrandingChoice({ originalHc: null, studioCredit: body.studioCredit !== false });
  const versions = await prisma.projectRenderVersion.findMany({
    where: { projectId: body.projectId },
    select: { createdAt: true, storyboardSnapshot: true },
  });
  const voicePath = typeof layers.voicePath === "string" ? layers.voicePath : "";
  const voiceRoot = path.resolve(process.cwd(), ".local-media", "creative", body.projectId);
  const voiceFile = path.resolve(voicePath);
  const voiceMtimeMs = voicePath && voiceFile.startsWith(`${voiceRoot}${path.sep}`)
    ? await stat(voiceFile).then((info) => info.mtimeMs).catch(() => null)
    : null;
  const recorded = voiceTakeLine({
    recordedSpoken: typeof layers.recordedSpoken === "string" ? layers.recordedSpoken : "",
    voiceMtimeMs,
    versions: versions.map((row) => ({
      spoken: row.storyboardSnapshot && typeof row.storyboardSnapshot === "object" && typeof (row.storyboardSnapshot as { spoken?: unknown }).spoken === "string"
        ? (row.storyboardSnapshot as { spoken: string }).spoken
        : "",
      createdAtMs: row.createdAt.getTime(),
    })),
  });
  if (media.hasVoiceStem && recordedSpeechDrift(draft.spoken, recorded)) {
    return NextResponse.json({
      ok: false,
      code: "SPEECH_DRIFT",
      question: "Je hebt de gesproken tekst aangepast. Wil je deze zin opnieuw laten inspreken?",
      voiceCost: null,
      lipsyncNeedsRenewal: true,
      providerCalls: 0,
      hcReserved: 0,
      hcConsumed: 0,
    }, { status: 409 });
  }
  if (!plan.executable) {
    return NextResponse.json({
      ok: false,
      code: "REVISION_NOT_READY",
      plan,
      promo,
      providerCalls: 0,
      hcReserved: 0,
      hcConsumed: 0,
    }, { status: 409 });
  }
  try {
    const result = await commitCustomerRevision({
      userId: user.id,
      projectId: body.projectId,
      sourceVersionId: typeof body.versionId === "string" ? body.versionId : null,
      instruction,
      subtitle: draft.subtitle,
      spoken: draft.spoken,
      onscreen: draft.onscreen,
      website: draft.website,
      musicVolume: draft.musicVolume,
      voiceVolume: numberIn(body.voiceVolume, 1, 0, 1),
      textSize: numberIn(body.textSize, 4, 1, 8),
      textX: numberIn(body.textX, 0.5, 0, 1),
      textY: numberIn(body.textY, 0.82, 0, 1),
      textColor: typeof body.textColor === "string" ? body.textColor : "white",
      studioCredit: body.studioCredit !== false,
      timecode: typeof body.timecode === "number" ? body.timecode : null,
      timecodeEnd: typeof body.timecodeEnd === "number" ? body.timecodeEnd : null,
    });
    return NextResponse.json({
      ok: true,
      ...result,
      plan,
      promo,
      providerCalls: 0,
      hcReserved: 0,
      hcConsumed: 0,
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "REVISION_FAILED";
    const status = code === "PROJECT_NOT_FOUND" ? 404 : code === "LOCAL_DATABASE_REQUIRED" ? 409 : 422;
    return NextResponse.json({
      ok: false,
      code,
      plan,
      providerCalls: 0,
      hcReserved: 0,
      hcConsumed: 0,
    }, { status });
  }
}
