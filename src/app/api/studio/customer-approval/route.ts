import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { applyCustomerApproval, readLiveProduction } from "@/server/studio/customer-live-production";
import { reviewTokenIsStale, verifyReviewToken } from "@/server/studio/live-notification-store";
import { localOwnerFromReviewToken } from "@/server/studio/local-owner-review";
import { prisma } from "@/lib/prisma";
import { musicDurationWarning } from "@/lib/studio-live-music-extend";
import { clipSeconds } from "@/lib/studio-selected-music";
import { planShortSocialCut } from "@/lib/studio-live-short-cut";
import { SERIES_FINISH_V73 } from "@/lib/studio-live-series-finish";
import { clothingRepairQuote, episode3ChristmasVisitChoices } from "@/lib/studio-live-clothing";
import { customerApprovalBlockedByQc } from "@/lib/studio-production-status";
import { episode3V9ClothingPreview, episode3V9CostEstimate, episode3V9ReferenceInventory, episode3V9ShotList, EPISODE_3_V9_PLATE_AUDIT } from "@/lib/studio-episode-3-v9-concept";
import { listAvailableEpisode3References } from "@/lib/studio-episode-3-demy-references";

async function reviewUser(request: Request, projectId: string, token: string) {
  const user = await requireActiveUser();
  if (!(user instanceof NextResponse)) return user;
  const local = await localOwnerFromReviewToken({
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    token,
    projectId,
  });
  if (!local) return user;
  return local;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const projectId = url.searchParams.get("projectId")?.trim() ?? "";
  const token = url.searchParams.get("token")?.trim() ?? "";
  if (!projectId) return NextResponse.json({ ok: false, code: "PROJECT_REQUIRED" }, { status: 400 });
  const user = await reviewUser(request, projectId, token);
  if (user instanceof NextResponse) return user;
  const live = await readLiveProduction(user.id, projectId);
  if (!live) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
  const currentVersion = live.previewVersion ?? 0;
  if (token && !verifyReviewToken(token, user.id, projectId)) {
    return NextResponse.json({ ok: false, code: "REVIEW_LINK_INVALID" }, { status: 403 });
  }
  const stale = Boolean(token) && reviewTokenIsStale(token, currentVersion);
  const versions = await prisma.projectRenderVersion.findMany({
    where: { projectId },
    select: { renderVersionNumber: true, settingsSnapshot: true },
    orderBy: { renderVersionNumber: "asc" },
  });
  const previous = versions.filter((row) => row.renderVersionNumber < currentVersion).at(-1);
  const previousSnapshot = previous?.settingsSnapshot && typeof previous.settingsSnapshot === "object"
    ? previous.settingsSnapshot as { fullUrl?: string; liveMasterUrl?: string }
    : null;
  const musicClip = live.music ? clipSeconds(live.music) : null;
  const warning = musicDurationWarning({
    clipSeconds: musicClip,
    videoSeconds: live.durationSeconds ?? null,
    source: live.music?.source ?? "tiktok_cml",
  });
  const endPose = live.shots.find((shot) => shot.id.includes("final-pose"))?.plateUrl ?? null;
  const episode3Review = live.shots.some((shot) => shot.id.startsWith("ep3-")) || /dennenboom|aflevering 3|episode 3/i.test(live.title ?? "");
  const availableReferences = episode3Review ? listAvailableEpisode3References() : [];
  return NextResponse.json({
    ok: true,
    projectId,
    live,
    currentVersion,
    staleLink: stale,
    latestReviewPath: `/studio/app/projects/${encodeURIComponent(projectId)}/review?stage=preproduction`,
    plates: live.shots.map((shot) => ({
      id: shot.id,
      plateUrl: shot.plateUrl ? `/api/studio/owned-media?projectId=${encodeURIComponent(projectId)}&kind=live-plate&id=${encodeURIComponent(shot.id)}` : null,
      endPlateUrl: shot.endPlateUrl ? `/api/studio/owned-media?projectId=${encodeURIComponent(projectId)}&kind=live-plate&id=${encodeURIComponent(`${shot.id}-end`)}` : null,
      motionUrl: shot.motionUrl ? `/api/studio/owned-media?projectId=${encodeURIComponent(projectId)}&kind=live-motion&id=${encodeURIComponent(shot.id)}` : null,
      speechUrl: shot.speechUrl ? `/api/studio/owned-media?projectId=${encodeURIComponent(projectId)}&kind=live-speech&id=${encodeURIComponent(shot.id)}` : null,
      speaker: shot.speaker,
    })),
    qcRecords: live.qcRecords ?? [],
    qcSummary: live.error === "PLATE_QC_FAILED" && !(live.qcRecords ?? []).some((record) => record.result === "PROVEN_FAIL")
      ? "De productie stopte bij de plaatcontrole. De oorspronkelijke multimodale foutreden is niet bewaard."
      : live.error === "PLATE_QC_FAILED"
        ? [...(live.qcRecords ?? [])].reverse().find((record) => record.result === "PROVEN_FAIL")?.reason ?? null
        : null,
    audioMasterUrl: live.audioMasterUrl ?? null,
    dialogueStemUrl: live.dialogueStemUrl ?? null,
    commercialStemUrl: live.commercialStemUrl ?? null,
    sfxStemUrl: live.sfxStemUrl ?? null,
    musicUrl: live.standaloneMusicUrl ?? null,
    previewUrl: live.status === "completed" && (live.fullUrl || live.masterUrl)
      ? `/api/studio/owned-media?projectId=${encodeURIComponent(projectId)}&kind=live-preview&id=${encodeURIComponent(projectId)}`
      : live.shots.find((shot) => shot.motionUrl)
        ? `/api/studio/owned-media?projectId=${encodeURIComponent(projectId)}&kind=live-motion&id=${encodeURIComponent(live.shots.find((shot) => shot.motionUrl)?.id ?? "scene-1")}`
        : null,
    subtitleUrl: live.srtUrl ?? live.vttUrl ?? null,
    subtitledUrl: live.subtitledUrl ?? null,
    endPoseUrl: endPose ? `/api/studio/owned-media?projectId=${encodeURIComponent(projectId)}&kind=live-plate&id=${encodeURIComponent(live.shots.find((shot) => shot.id.includes("final-pose"))?.id ?? "")}` : null,
    previousPreviewUrl: previousSnapshot?.fullUrl ?? previousSnapshot?.liveMasterUrl ?? null,
    previousVersion: previous?.renderVersionNumber ?? null,
    musicWarning: warning,
    shortCut: planShortSocialCut({ shots: live.shots.map((shot) => ({ id: shot.id, seconds: shot.seconds, speech: shot.speech })), targetSeconds: musicClip ?? 22.37 }),
    seriesFinish: SERIES_FINISH_V73,
    clothingChoices: episode3Review ? episode3V9ClothingPreview() : [],
    clothingRepair: !episode3Review
      ? undefined
      : (live.previewVersion ?? 0) >= 9
        ? { plates: [], localPossible: [], paidRequired: [], estimatedUsdMin: 0, estimatedUsdMax: 0, started: true }
        : clothingRepairQuote(live.shots.map((shot) => shot.id)),
    qcBlocked: live.status === "awaiting_first_approval" || live.status === "awaiting_final_approval" || (live.status === "needs_review" && live.error === "PLATE_QC_NEEDS_REVIEW" && Boolean(live.firstApproval?.approvedAt))
      ? false
      : customerApprovalBlockedByQc({ internalQcPassed: live.internalQcPassed, qcNeedsReview: live.qcNeedsReview }),
    v9Concept: episode3Review ? {
      version: 9,
      rendered: (live.previewVersion ?? 0) >= 9,
      shots: episode3V9ShotList(availableReferences, (live.previewVersion ?? 0) >= 9),
      plateAudit: EPISODE_3_V9_PLATE_AUDIT,
      references: episode3V9ReferenceInventory(availableReferences),
      cost: episode3V9CostEstimate(),
    } : undefined,
    costConfirmationRequired: true,
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { projectId?: string; stage?: "first" | "final" | "save" | "change"; instruction?: string; token?: string; costConfirmed?: boolean; version?: number } | null;
  const projectId = body?.projectId?.trim() ?? "";
  if (!projectId || !body?.stage) return NextResponse.json({ ok: false, code: "APPROVAL_REQUIRED" }, { status: 400 });
  const user = await reviewUser(request, projectId, body.token ?? "");
  if (user instanceof NextResponse) return user;
  if (body.token && !verifyReviewToken(body.token, user.id, projectId)) {
    return NextResponse.json({ ok: false, code: "REVIEW_LINK_INVALID" }, { status: 403 });
  }
  try {
    const result = await applyCustomerApproval({
      userId: user.id,
      email: user.email,
      role: user.role,
      projectId,
      stage: body.stage,
      instruction: body.instruction,
      costConfirmed: body.costConfirmed,
      version: body.version,
    });
    return NextResponse.json({ ...result, providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status: result.ok ? 200 : 409 });
  } catch (error) {
    return NextResponse.json({ ok: false, code: error instanceof Error ? error.message : "APPROVAL_FAILED", providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status: 409 });
  }
}
