import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { planUniversalDirectorTurn, discoverUniversalDirector } from "@/lib/studio-universal-director";
import { capabilityInventoryCounts, listStudioCapabilities } from "@/lib/studio-universal-capability-registry";
import { executeRegisteredStudioCapability } from "@/server/studio/studio-capability-executor";
import { presentForDirectorPlan } from "@/server/studio/director-plan-present";
import { parseLiveCaptionEdit } from "@/lib/studio-live-caption-revision";
import { parseLiveTimelineEdit, planLiveTimelineEdit } from "@/lib/studio-live-timeline-edit";
import { readLiveProduction } from "@/server/studio/customer-live-production";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET() {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  return NextResponse.json({
    ok: true,
    capabilities: listStudioCapabilities(),
    discovered: discoverUniversalDirector(),
    counts: capabilityInventoryCounts(),
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
  });
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = await request.json().catch(() => null) as {
    message?: string;
    capabilityId?: string;
    confirmed?: boolean;
    assetIds?: string[];
    audioAssetId?: string | null;
    musicAssetId?: string | null;
    sfxAssetId?: string | null;
    prompt?: string;
    text?: string;
    characterId?: string;
    consentConfirmed?: boolean;
    projectId?: string;
    sourceVersion?: number;
    voiceId?: string;
    present?: Record<string, unknown>;
  } | null;
  if (body?.capabilityId) {
    try {
      const result = await executeRegisteredStudioCapability({
        ownerId: user.id,
        user,
        capabilityId: body.capabilityId,
        confirmed: body.confirmed === true,
        assetIds: body.assetIds,
        audioAssetId: body.audioAssetId,
        musicAssetId: body.musicAssetId,
        sfxAssetId: body.sfxAssetId,
        message: body.message,
        prompt: body.prompt,
        text: body.text,
        characterId: body.characterId,
        consentConfirmed: body.consentConfirmed === true,
        projectId: body.projectId,
        sourceVersion: body.sourceVersion,
        voiceId: body.voiceId,
      });
      return NextResponse.json(result, { status: result.ok === false ? 409 : "queued" in result && result.queued === true ? 202 : 200 });
    } catch (error) {
      const code = error instanceof Error ? error.message : "CAPABILITY_FAILED";
      const reply = code === "STALE_REVIEW_VERSION"
        ? "De bronversie is gewijzigd. Vraag een nieuw voorstel aan."
        : code === "TIMELINE_SOURCE_UNAVAILABLE" || code === "CAPTIONS_SOURCE_MISSING"
          ? "Een benodigde bron is niet beschikbaar. De eerdere versies blijven staan."
          : undefined;
      return NextResponse.json({ ok: false, code, reply, paidStarted: false, providerCalls: 0, hcConsumed: 0 }, { status: 409 });
    }
  }
  const message = body?.message?.trim() ?? "";
  if (!message) return NextResponse.json({ ok: false, code: "MESSAGE_REQUIRED" }, { status: 400 });
  const present = await presentForDirectorPlan(user.id, message, body?.present);
  let sourceVersion: number | undefined;
  const timeline = parseLiveTimelineEdit(message);
  if (parseLiveCaptionEdit(message) || timeline) {
    const live = typeof body?.projectId === "string" ? await readLiveProduction(user.id, body.projectId) : null;
    sourceVersion = live && (live.status === "completed" || live.status === "awaiting_final_approval") ? live.previewVersion : undefined;
    present.project = Boolean(sourceVersion);
    if (timeline) {
      delete present.timelineUnavailable;
      if (live && sourceVersion) {
        const proposed = planLiveTimelineEdit(live, timeline);
        if (!proposed.ok) present.timelineUnavailable = proposed.reason;
        else if (!proposed.changed) present.timelineUnavailable = "Deze wijziging is al toegepast of verandert niets. Er wordt niets gerenderd.";
      }
    }
  }
  const plan = planUniversalDirectorTurn({
    message,
    present,
    confirmed: body?.confirmed === true,
  });
  return NextResponse.json({
    ok: true,
    plan,
    sourceVersion,
    paidStarted: false,
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
  });
}
