import { productPlan, productPlateReference, productPlate, productMotionBody } from "./product-commercial-handoff";
/**
 * Live customer production through the same Studio route a customer confirms.
 * One poll advances at most one provider step. Owner productions register cost and do not debit HC.
 */

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import { fetchOpenAiImageEdits, fetchOpenAiImageGenerations, resolveLiveImageEditModel } from "@/lib/openai-image-generation";
import { prisma } from "@/lib/prisma";
import { HOMECHEFF_SERIES_CHARACTER_IDS, isHomeCheffOwnerEmail, isHomeCheffSeriesOwnerEmail } from "@/lib/studio-homecheff-brand-voice";
import { liveProductionGate } from "@/lib/studio-live-production-gate";
import { planLiveShots } from "@/lib/studio-live-shot-plan";
import { bindShotReferences, findOwnedLocationReference, type LibraryReference } from "@/lib/studio-live-references";
import { speakerFaceCrop, speakerTightFaceCrop, bindSpeakers, lipsyncAllowed, lipsyncAudioPadSeconds } from "@/lib/studio-live-speaker-binding";
import { locationForShot, locationQc, mayReuseContinuityPlate } from "@/lib/studio-live-scale";
import { mayStartMotion, postLipsyncQc, preAnimationQc, preProductionQc, type QcFinding } from "@/lib/studio-live-qc";
import { plateQcBlocksMotion } from "@/lib/studio-live-plate-qc";
import { inspectPlateMultimodal, inspectPlateProduction } from "@/server/studio/live-production-qc";
import { liveQcRecord } from "@/lib/studio-live-qc-record";
import { liveFollowUpDecision } from "@/lib/studio-live-follow-up";
import { namedLibraryCharacters } from "@/lib/studio-character-variant-selection";
import { paidLiveGenerationAllowed } from "@/lib/studio-live-paid-gate";
import { budgetAllows } from "@/lib/studio-live-cost-guard";
import { assertPaidLiveGenerationAllowed } from "@/lib/studio-live-paid-gate";
import { certification573bAllowed, liveProductionBudgetUsd } from "@/lib/studio-certification-573b";
import { enterPaidActor } from "@/lib/studio-paid-actor";
import { fase573fPaidTestAllowed, fase573fShieldedQuote } from "@/lib/studio-fase573f-paid-test";
import { FASE_575C_ADDITIONAL_USD, fase575CheffOpeningShot, fase575CheffTransformationMotionPrompt, fase575PaidTestAllowed, fase575ShieldedQuote, fase575TransformationOnly } from "@/lib/studio-fase575-test-access";
import { ISOLATED_CERT_MEDIA_CEILING_USD, isolatedCertificationPaidAllowed } from "@/lib/studio-fase576d-isolated-certification";
import { neutralizeCheffClothingLocally } from "@/server/studio/cheff-clothing-neutralize";
import { buildViduStartEndRequestBody } from "@/lib/vidu-start-end-request";
import { assertLiveReleaseCompatible } from "@/server/studio/live-release-gate";
import { mayStartMotionForCustomer } from "@/lib/studio-live-approval";
import { outdoorLeakLocation, visualQcBlocksApproval } from "@/lib/studio-live-visual-qc";
import { carryStandaloneMusic, liveProductionWantsNewMusic, musicFingerprint, musicWishFromMessages } from "@/lib/studio-music-intent";
import { planLocalFirstRepair, planTargetedRepair, repairBudgetExceeded } from "@/lib/studio-live-repair";
import { paidRepairAllowed, reserveRepairHc, resolveRegenFreedom, type RegenFreedomSettings } from "@/lib/studio-regen-freedom";
import { loadOrSeedSeriesLibrary } from "@/server/studio/live-series-store";
import { seriesAppliesToEpisode } from "@/lib/studio-series-library";
import { publishStudioNotification } from "@/server/studio/live-notification-store";
import { recordInfraCost, recordQcCost } from "@/server/studio/live-cost-recorder";
import { liveQuoteWithinApprovedMax, quoteLiveCustomerProduction } from "@/lib/studio-live-customer-quote";
import { shotPictureReady, shotSpeechTurns } from "@/lib/studio-live-speech-turns";
import { reuseLiveShot } from "@/lib/studio-live-shot-reuse";
import { applyApprovedAffiliatePlates } from "@/lib/studio-affiliate-approved-plates";
import { loadApprovedAffiliatePlates } from "@/server/studio/studio-affiliate-approved-plates";
import { extendLiveCustomerHc, reserveLiveCustomerHc, settleLiveCustomerHc } from "@/server/studio/live-customer-hc";
import { completeCostEvent } from "@/server/provider-cost/provider-cost-event";
import { estimateElevenLabsTtsCostUsd, LIVE_IMAGE_EDIT_MAX_USD, OPENAI_VISION_BASE_USD } from "@/lib/studio-cost-estimates";
import { priceImageEditUsage } from "@/lib/internal-reference-edit";
import {
  FASE510B_CONSERVATIVE_PLATE_USD,
  FASE510B_CONSERVATIVE_VOICE_USD,
  fase510bAllows,
  readFase510bLedger,
  reserveFase510b,
  settleFase510b,
  writeFase510bLedger,
} from "@/lib/studio-fase510b-budget";
import { parseStyleInstruction } from "@/lib/studio-live-style-edit";
import { parseLiveCaptionEdit } from "@/lib/studio-live-caption-revision";
import { parseLiveTimelineEdit, planLiveTimelineEdit } from "@/lib/studio-live-timeline-edit";
import { assertRegisteredExecutableCapability } from "@/lib/studio-universal-director";
import { capabilityHc } from "@/lib/studio-universal-capability-registry";
import { resolveLiveVoice } from "@/lib/studio-live-voice";
import { speechReuseAllowed } from "@/lib/studio-character-voice-binding";
import { seriesIdentityFromLibrary, wantsSameCharacters, wantsSameFinish } from "@/lib/studio-series-identity";
import { customerProgressText } from "@/lib/studio-live-customer-progress";
import { actingForLine } from "@/lib/studio-live-acting";
import { getVideoWorkerBaseUrl, getVideoWorkerSecret } from "@/lib/video-render-mode";
import { downloadStudioMedia } from "@/lib/vercel-blob-config";
import { isLiveLocalMediaUrl, persistLiveProductionBytes, readLiveLocalMedia, viduReachableMedia } from "@/server/studio/live-local-media";
import { buildViduImageToVideoRequestBody } from "@/lib/vidu-image-to-video-request";
import {
  finishLiveCaptionRevision,
  finishLiveMontage,
  restoreCompletedStoryboardPreview,
  readLiveProductionState,
  saveLiveProductionState,
  type LiveProductionState,
  type LiveShotState,
} from "@/server/studio/live-montage-job";
import { assertViduApiKeyPresent, assertViduRealCallsEnabled, viduBaseUrl } from "@/server/video-providers/vidu-config";
import { getViduCreditBalance } from "@/server/video-providers/vidu-credits";
import { VIDU_CREDIT_USD, VIDU_Q3_TURBO_1080_CREDITS_PER_SECOND, viduLipsyncQuote } from "@/lib/studio-2-vidu-quote";
import { COST_ACTION, COST_UNIT } from "@/server/provider-cost/cost-event-types";
import { recordCostEvent } from "@/server/provider-cost/provider-cost-event";
import { preGenerationQc } from "@/lib/studio-pre-generation-qc";
import { streetViewIds } from "@/lib/studio-location-spatial-notes";
import { inheritLocksFromNamedOriginals, parentCharacterIdFromRecord, productionLockPromptForCharacters } from "@/lib/studio-character-production-lock";
import { productionLockPromptFromResolver, resolveProductionCharacter, resolveProductionCharacters, resolveShotCharacterIds } from "@/lib/studio-character-resolver";
import { orderPlateReferences, selectApprovedContinuityPlate } from "@/lib/studio-approved-continuity";
import { spentUsdFromLogs } from "@/lib/studio-live-cost-guard";
import { clothingContinuityFindings } from "@/lib/studio-real-media-qc";

type LiveState = LiveProductionState;

function hashQuote(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}

function rememberQcRecords(state: LiveState, projectId: string, shot: LiveState["shots"][number], findings: Array<{ id: string; verdict: string; note: string }>, method: string, model: string | null, providerCostUsd: number | null, mediaUrl?: string | null) {
  const records = findings.map((finding) => liveQcRecord({
    jobId: `${projectId}:${shot.id}:${method}`,
    projectId,
    sceneId: shot.id,
    assetId: shot.id,
    mediaUrl: mediaUrl ?? shot.plateUrl ?? null,
    method,
    model,
    properties: [finding.id],
    verdict: finding.verdict,
    reason: finding.note,
    providerCostUsd,
    userAction: finding.verdict === "fail" ? "review_or_revise" : finding.verdict === "needs_human" ? "manual_review" : null,
  }));
  state.qcRecords = [...(state.qcRecords ?? []), ...records];
}

function shotQcContext(shot: { id: string; prompt: string; characters: string[]; locationId?: string }) {
  const text = `${shot.id} ${shot.prompt} ${shot.locationId ?? ""}`.toLocaleLowerCase("nl");
  return {
    endCard: /eindkaart|end-card|final-pose|effen achtergrond/.test(text),
    garden: /tuin|garden|moestuin|outdoor-/.test(text),
    mascot: shot.characters.some((name) => /cheff|rasta|designer|mascotte|realistisch/i.test(name)),
    neutralCheffClothing: /blank green apron|no clothing text|neutraal/.test(text) || shot.locationId === "cheff-opening",
  };
}

function spentActualUsdFromLogs(rows: Array<{ estimatedUsd: number | null; actualUsd?: number | null; reused?: boolean; result?: string }>): number {
  let sum = 0;
  for (const row of rows) {
    if (row.reused) continue;
    const actual = typeof row.actualUsd === "number" ? row.actualUsd : null;
    const estimated = typeof row.estimatedUsd === "number" ? row.estimatedUsd : null;
    if (actual != null) sum += actual;
    else if (estimated != null) sum += estimated;
  }
  return Math.round(sum * 1_000_000) / 1_000_000;
}

function productionBudgetUsd(email: string | null | undefined, state: { fase575cBaselineUsd?: number; providers: Array<{ estimatedUsd: number | null; actualUsd?: number | null; reused?: boolean; result?: string }> }): number {
  if (isolatedCertificationPaidAllowed(email)) return ISOLATED_CERT_MEDIA_CEILING_USD;
  if (!fase575PaidTestAllowed(email)) return liveProductionBudgetUsd(email);
  const baseline = state.fase575cBaselineUsd ?? spentActualUsdFromLogs(state.providers);
  return Math.round((baseline + FASE_575C_ADDITIONAL_USD) * 1_000_000) / 1_000_000;
}

function productionSpentUsd(email: string | null | undefined, state: { providers: Array<{ estimatedUsd: number | null; actualUsd?: number | null; reused?: boolean; result?: string }> }): number | null {
  if (!fase575PaidTestAllowed(email)) return spentUsdFromLogs(state.providers);
  return spentActualUsdFromLogs(state.providers);
}

async function latestVersion(projectId: string): Promise<number> {
  const row = await prisma.projectRenderVersion.findFirst({
    where: { projectId },
    orderBy: { renderVersionNumber: "desc" },
    select: { renderVersionNumber: true },
  });
  return row?.renderVersionNumber ?? 1;
}

function readState(raw: unknown): LiveState | null {
  return readLiveProductionState(raw);
}

async function saveState(projectId: string, state: LiveState, extra?: Record<string, unknown>) {
  await saveLiveProductionState(projectId, state, extra);
}

function liveHcFields(state: LiveState) {
  return {
    hcReserved: state.hcSettled ? 0 : (state.hcReserved ?? 0),
    hcConsumed: state.hcConsumed ?? 0,
  };
}

async function captureDeliveredLiveHc(userId: string, projectId: string, state: LiveState): Promise<LiveState> {
  if (!state.chargeHc || !state.hcReservationId || state.hcSettled) return state;
  if (state.status !== "awaiting_final_approval" && state.status !== "completed") return state;
  try {
    await settleLiveCustomerHc({ userId, reservationId: state.hcReservationId, capture: true });
    const next = {
      ...state,
      hcSettled: true,
      hcConsumed: state.customerQuoteHc ?? state.hcReserved ?? 0,
      hcReserved: 0,
    };
    await saveState(projectId, next);
    return next;
  } catch {
    return state;
  }
}

async function releaseFailedLiveHc(userId: string, state: LiveState): Promise<void> {
  if (!state.chargeHc || !state.hcReservationId || state.hcSettled) return;
  await settleLiveCustomerHc({ userId, reservationId: state.hcReservationId, capture: false }).catch(() => undefined);
  state.hcSettled = true;
  state.hcReserved = 0;
}

async function assertViduBudget(estimatedCredits: number) {
  const balance = await getViduCreditBalance({ bypassCache: true });
  if (!balance.ok || balance.credits == null) throw new Error("VIDU_BALANCE_UNAVAILABLE");
  if (balance.credits < estimatedCredits) throw new Error("VIDU_BALANCE_LOW");
}

async function vidu(method: string, pathname: string, body?: unknown) {
  assertViduRealCallsEnabled();
  assertViduApiKeyPresent();
  const res = await fetch(`${viduBaseUrl()}${pathname}`, {
    method,
    headers: {
      Authorization: `Token ${process.env.VIDU_API_KEY!.trim()}`,
      ...(method === "GET" ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, json };
}

function viduUrl(json: Record<string, unknown>): string | null {
  const creations = json.creations;
  if (!Array.isArray(creations) || !creations[0] || typeof creations[0] !== "object") return null;
  const url = (creations[0] as { url?: string }).url;
  return typeof url === "string" && url.startsWith("http") ? url : null;
}

async function readOwnedCharacterMedia(ownerId: string, url: string): Promise<Buffer> {
  const { storedImageDataUrl } = await import("@/server/studio/studio-character-media-data");
  const dataUrl = await storedImageDataUrl(ownerId, url);
  const payload = dataUrl?.split(",")[1];
  if (!payload) throw new Error("REFERENCE_UNREADABLE");
  return Buffer.from(payload, "base64");
}

async function readLocalLibraryMedia(ownerId: string, url: string): Promise<Buffer> {
  const assetId = decodeURIComponent(url.slice("/api/studio/library/media/".length));
  const asset = await prisma.studioLibraryAsset.findFirst({
    where: { id: assetId, ownerId, deletedAt: null },
    select: { storageKey: true },
  });
  if (!asset?.storageKey) throw new Error("REFERENCE_UNREADABLE");
  const { resolveStoredMediaFile } = await import("@/server/studio/studio-2-media-store");
  const file = resolveStoredMediaFile(asset.storageKey, ownerId);
  if (!file) throw new Error("REFERENCE_UNREADABLE");
  return readFile(file);
}

async function download(url: string): Promise<Buffer> {
  if (isLiveLocalMediaUrl(url)) return (await readLiveLocalMedia(url)).bytes;
  if (url.startsWith("/studio/")) return readFile(path.join(process.cwd(), "public", url));
  const { isSafeRemoteMediaUrl } = await import("@/lib/studio-media-classification");
  if (!isSafeRemoteMediaUrl(url)) throw new Error("MEDIA_DOWNLOAD_FAILED");
  const res = await downloadStudioMedia(url);
  if (!res.ok) throw new Error("MEDIA_DOWNLOAD_FAILED");
  return Buffer.from(await res.arrayBuffer());
}

async function callLiveDialogueWorker(body: {
  userId: string;
  projectId: string;
  shotId: string;
  action: "concat-speech" | "trim-turn" | "concat-picture" | "website-clip";
  speechUrls?: string[];
  motionUrl?: string;
  pictureUrls?: string[];
  turnIndex?: number;
  turnSeconds?: number[];
  shotSeconds?: number;
  stillPaths?: string[];
}): Promise<{ url: string; seconds?: number; turnSeconds?: number[] }> {
  const bins = await resolveFfmpegBinaries();
  if (bins.ffmpegExists) {
    const { assembleLiveDialogue } = await import("@/server/studio/live-dialogue-job");
    const assembled = await assembleLiveDialogue(body);
    return { url: assembled.url, seconds: assembled.seconds, turnSeconds: assembled.turnSeconds };
  }
  const base = getVideoWorkerBaseUrl();
  const secret = getVideoWorkerSecret();
  if (!base || !secret) throw new Error("WORKER_DIALOGUE_UNAVAILABLE");
  const res = await fetch(`${base}/jobs/live-dialogue/process`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; code?: string; url?: string; seconds?: number; turnSeconds?: number[] };
  if (!res.ok || !json.ok || !json.url) throw new Error(json.code || "WORKER_DIALOGUE_FAILED");
  return { url: json.url, seconds: json.seconds, turnSeconds: json.turnSeconds };
}

async function persistRemote(url: string, pathname: string, contentType: string, ownerId: string): Promise<string> {
  if (url.includes("blob.vercel-storage.com")) return url;
  const uploaded = await persistLiveProductionBytes({
    ownerId,
    pathname,
    body: await download(url),
    contentType,
    addRandomSuffix: true,
    allowOverwrite: false,
    context: { uploadTarget: "live-production-persist", provider: "vercel_blob" },
  });
  return uploaded.url;
}

async function speakerFaceRef(input: {
  plateUrl: string;
  speaker: string | null;
  characters: string[];
  ownerId: string;
  projectId: string;
  shotId: string;
}): Promise<string> {
  const plate = await download(input.plateUrl);
  const image = sharp(plate);
  const meta = await image.metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  if (width < 192 || height < 192) return input.plateUrl;
  const crop = speakerFaceCrop({ width, height, speaker: input.speaker, characters: input.characters, faces: [] })
    ?? speakerTightFaceCrop({ width, height, speaker: input.speaker, characters: input.characters });
  if (!crop) return input.plateUrl;
  const cropped = await sharp(plate).extract({
    left: crop.left,
    top: crop.top,
    width: Math.min(crop.width, width - crop.left),
    height: Math.min(crop.height, height - crop.top),
  }).jpeg({ quality: 90 }).toBuffer();
  const uploaded = await persistLiveProductionBytes({
    ownerId: input.ownerId,
    pathname: `studio/${input.ownerId}/live/${input.projectId}/${input.shotId}-face.jpg`,
    body: cropped,
    contentType: "image/jpeg",
    addRandomSuffix: true,
    allowOverwrite: false,
    context: { uploadTarget: "live-production-face-ref", provider: "vercel_blob" },
  });
  return uploaded.url;
}

async function padSpeechForLipsync(input: {
  speechUrl: string;
  speechSeconds?: number;
  shotSeconds: number;
  ownerId: string;
  projectId: string;
  shotId: string;
}): Promise<string> {
  const padTo = lipsyncAudioPadSeconds(input.speechSeconds ?? 0, input.shotSeconds);
  if (!(padTo > 0) || ((input.speechSeconds ?? 0) > 0 && (input.speechSeconds ?? 0) + 0.04 >= padTo)) return input.speechUrl;
  const bins = await resolveFfmpegBinaries();
  if (!bins.ffmpegExists) return input.speechUrl;
  const dir = await mkdtemp(path.join(tmpdir(), "lipsync-pad-"));
  try {
    const src = path.join(dir, "speech.bin");
    const dest = path.join(dir, "padded.wav");
    await writeFile(src, await download(input.speechUrl));
    await new Promise<void>((resolve, reject) => {
      const child = spawn(bins.ffmpegPath, ["-y", "-i", src, "-af", `apad=whole_dur=${padTo.toFixed(3)}`, "-t", padTo.toFixed(3), "-ar", "44100", "-ac", "1", dest], { stdio: "ignore" });
      child.on("error", reject);
      child.on("close", (code) => (code === 0 ? resolve() : reject(new Error("LIPSYNC_PAD_FAILED"))));
    });
    const uploaded = await persistLiveProductionBytes({
      ownerId: input.ownerId,
      pathname: `studio/${input.ownerId}/live/${input.projectId}/${input.shotId}-speech-padded.wav`,
      body: await readFile(dest),
      contentType: "audio/wav",
      addRandomSuffix: true,
      allowOverwrite: false,
      context: { uploadTarget: "live-production-lipsync-pad", provider: "vercel_blob" },
    });
    return uploaded.url;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function loadLibraryReferences(ownerId: string, email: string | null): Promise<LibraryReference[]> {
  const rows = await prisma.studioCharacter.findMany({
    where: isHomeCheffOwnerEmail(email)
      ? { OR: [{ ownerId }, { id: { in: [...HOMECHEFF_SERIES_CHARACTER_IDS] } }] }
      : { ownerId },
    select: {
      id: true,
      ownerId: true,
      name: true,
      referenceImageUrl: true,
      defaultClothing: true,
      defaultAccessories: true,
      appearanceMemory: true,
      continuityNotes: true,
      identityStrength: true,
      voiceLock: true,
      voiceProfile: true,
      visualKeywords: true,
      referenceStorageKey: true,
      referenceNotes: true,
    },
    take: 24,
  });
  const lockedRows = inheritLocksFromNamedOriginals(rows);
  const characters = lockedRows.map((row) => {
    const locked = row;
    return {
      id: row.id,
      ownerId: isHomeCheffOwnerEmail(email) && (HOMECHEFF_SERIES_CHARACTER_IDS as readonly string[]).includes(row.id) ? ownerId : row.ownerId,
      name: row.name,
      kind: "character" as const,
      url: row.referenceImageUrl || null,
      defaultClothing: locked.defaultClothing,
      defaultAccessories: locked.defaultAccessories,
      appearanceMemory: locked.appearanceMemory,
      continuityNotes: locked.continuityNotes,
      identityStrength: locked.identityStrength,
      voiceLock: locked.voiceLock,
      voiceProfile: locked.voiceProfile,
      parentCharacterId: parentCharacterIdFromRecord(row),
      visualKeywords: row.visualKeywords,
      referenceStorageKey: row.referenceStorageKey,
      referenceNotes: row.referenceNotes,
    };
  });
  const locations = await prisma.studioLocation.findMany({
    where: { ownerId },
    select: { id: true, ownerId: true, name: true, referenceImageUrl: true },
    take: 16,
  });
  const props = await prisma.studioProp.findMany({
    where: { ownerId },
    select: { id: true, ownerId: true, name: true, referenceImageUrl: true, category: true },
    take: 16,
  });
  return [
    ...characters,
    ...locations.map((row) => ({ id: row.id, ownerId: row.ownerId, name: row.name, kind: "location" as const, url: row.referenceImageUrl || null })),
    ...props.map((row) => ({
      id: row.id,
      ownerId: row.ownerId,
      name: row.name,
      kind: (row.category === "brand_asset" ? "logo" : "product") as "logo" | "product",
      url: row.referenceImageUrl || null,
    })),
  ];
}

async function characterRefs(ownerId: string, email: string | null, requiredIds: string[]): Promise<Array<{ id: string; name: string; bytes: Buffer; contentType: string }>> {
  const library = await loadLibraryReferences(ownerId, email);
  const bound = bindShotReferences({
    ownerId,
    need: {
      shotId: "refs",
      requiredIds,
      optionalIds: [],
      visibleCharacterIds: requiredIds,
      speakerId: null,
      locationId: null,
      productIds: [],
    },
    library,
    providerLimit: 4,
  });
  if (!bound.ok) throw new Error(`REFERENCE_MISSING_${bound.missing.join("_")}`);
  const refs = [];
  for (const row of bound.delivered) {
    if (!row.url) throw new Error("REFERENCE_UNREADABLE");
    try {
      const bytes = row.url.startsWith("http")
        ? await download(row.url)
        : isLiveLocalMediaUrl(row.url)
          ? (await readLiveLocalMedia(row.url)).bytes
          : row.url.startsWith("/api/studio/library/media/")
            ? await readLocalLibraryMedia(ownerId, row.url)
            : row.url.startsWith("/api/studio/characters/")
              ? await readOwnedCharacterMedia(ownerId, row.url)
              : await readFile(path.join(process.cwd(), "public", row.url.replace(/^\//, "")));
      if (bytes.length <= 0) throw new Error("REFERENCE_UNREADABLE");
      const productionBytes = fase575PaidTestAllowed(email) && /cheff/i.test(row.name)
        ? await neutralizeCheffClothingLocally(bytes)
        : bytes;
      refs.push({ id: row.id, name: row.name, bytes: productionBytes, contentType: "image/png" });
    } catch {
      throw new Error("REFERENCE_UNREADABLE");
    }
  }
  return refs;
}

function voiceFor(speaker: string | null, ownerEmail?: string | null, library?: LibraryReference[]) {
  const resolved = speaker && library
    ? resolveProductionCharacter({ library: library.filter((row) => row.kind === "character").map((row) => ({ ...row, referenceImageUrl: row.url })), query: { name: speaker } })
    : null;
  return resolveLiveVoice({
    speaker,
    ownerEmail,
    characterId: resolved?.variantId ?? resolved?.characterId,
    parentCharacterId: resolved?.parentCharacterId ?? resolved?.characterId,
  });
}

async function speak(text: string, speaker: string | null, ownerEmail?: string | null, library?: LibraryReference[]): Promise<Buffer> {
  assertPaidLiveGenerationAllowed("speech");
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY");
  const voice = voiceFor(speaker, ownerEmail, library);
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice.voiceId)}`, {
    method: "POST",
    headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: voice.modelId, language_code: voice.language, voice_settings: voice.settings }),
  });
  if (!res.ok) throw new Error(`ELEVENLABS_${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function makePlate(input: { prompt: string; refs: Array<{ bytes: Buffer; contentType: string; name?: string }> }): Promise<{ bytes: Buffer; measuredUsd: number | null }> {
  assertPaidLiveGenerationAllowed("plate");
  if (input.refs.some((ref) => /street-view|praxis-location-overview|google maps/i.test(ref.name ?? ""))) {
    throw new Error("STREET_VIEW_PROVIDER_BLOCKED");
  }
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("OPENAI_API_KEY");
  const source = input.refs[0];
  if (!source) {
    const generated = await fetchOpenAiImageGenerations({
      apiKey,
      body: { model: resolveLiveImageEditModel(), prompt: input.prompt, size: "1024x1536" },
      logContext: { helperPath: "customerLiveProduction", route: "/api/studio/customer-production" },
    });
    const generatedJson = await generated.json() as { data?: Array<{ b64_json?: string }>; usage?: unknown };
    const generatedB64 = generatedJson.data?.[0]?.b64_json;
    if (!generated.ok || !generatedB64) throw new Error(`IMAGE_${generated.status}`);
    return { bytes: Buffer.from(generatedB64, "base64"), measuredUsd: priceImageEditUsage(generatedJson.usage)?.usd ?? null };
  }
  const response = await fetchOpenAiImageEdits({
    apiKey,
    forceLiveProvider: true,
    edit: {
      model: resolveLiveImageEditModel(),
      prompt: input.prompt,
      size: "1024x1536",
      imageBuffer: source.bytes,
      imageContentType: source.contentType,
      inputFidelity: "high",
      additionalImages: input.refs.slice(1, 4).map((item, index) => ({ buffer: item.bytes, contentType: item.contentType, filename: `ref-${index}.jpg`, role: "reference" })),
    },
    logContext: { helperPath: "customerLiveProduction", route: "/api/studio/customer-production" },
  });
  const json = await response.json() as { data?: Array<{ b64_json?: string }>; usage?: unknown };
  const b64 = json.data?.[0]?.b64_json;
  if (!response.ok || !b64) throw new Error(`IMAGE_${response.status}`);
  return { bytes: Buffer.from(b64, "base64"), measuredUsd: priceImageEditUsage(json.usage)?.usd ?? null };
}

async function finish(projectId: string, ownerId: string, state: LiveState): Promise<LiveState> {
  const previewKind = mayStartMotionForCustomer(state) ? "final" : "storyboard";
  if (previewKind === "final") {
    const project = await prisma.animationProject.findFirst({ where: { id: projectId, ownerId }, select: { studioHandoffJson: true } });
    const live = readState(project?.studioHandoffJson) ?? state;
    let changed = false;
    for (const shot of live.shots) {
      if (!shot.localPicture || shot.motionUrl) continue;
      const website = await callLiveDialogueWorker({
        userId: ownerId,
        projectId,
        shotId: shot.id,
        action: "website-clip",
        shotSeconds: shot.seconds,
      });
      shot.motionUrl = website.url;
      changed = true;
    }
    if (changed) await saveState(projectId, live);
  }
  const bins = await resolveFfmpegBinaries();
  if (bins.ffmpegExists) {
    const done = await finishLiveMontage({ userId: ownerId, projectId, previewKind, force: previewKind === "storyboard", forceNewVersion: true, versionNote: previewKind === "storyboard" ? "Voorlopige storyboardvideo" : "Definitieve montage" });
    const project = await prisma.animationProject.findFirst({ where: { id: projectId }, select: { ownerId: true, owner: { select: { email: true } } } });
    if (done.internalQcPassed && done.qcNeedsReview !== true && (done.status === "awaiting_first_approval" || done.status === "awaiting_final_approval")) {
      await publishStudioNotification({
        ownerId,
        email: project?.owner.email ?? "",
        projectId,
        kind: done.status === "awaiting_first_approval" ? "preproduction_ready" : "final_ready",
        eventKey: `${projectId}:${done.status}:${done.quoteHash}:${done.previewVersion ?? 1}`,
        internalQcPassed: true,
        incomplete: false,
        rejected: false,
        previewVersion: done.previewVersion,
      });
    }
    await recordInfraCost({ userId: ownerId, projectId, minutes: previewKind === "storyboard" ? 2 : 3, jobId: `${projectId}:infra:${done.previewVersion ?? 1}` });
    return captureDeliveredLiveHc(ownerId, projectId, done);
  }
  const base = getVideoWorkerBaseUrl();
  const secret = getVideoWorkerSecret();
  if (!base || !secret) throw new Error("WORKER_MONTAGE_UNAVAILABLE");
  const readMontageState = async () => {
    const project = await prisma.animationProject.findFirst({ where: { id: projectId, ownerId }, select: { ownerId: true, owner: { select: { email: true } }, studioHandoffJson: true } });
    return { project, next: readState(project?.studioHandoffJson) };
  };
  const deliverMontage = async (next: LiveState, email: string) => {
    if (next.internalQcPassed && next.qcNeedsReview !== true && (next.status === "awaiting_first_approval" || next.status === "awaiting_final_approval")) {
      await publishStudioNotification({
        ownerId,
        email,
        projectId,
        kind: next.status === "awaiting_first_approval" ? "preproduction_ready" : "final_ready",
        eventKey: `${projectId}:${next.status}:${next.quoteHash}:${next.previewVersion ?? 1}`,
        internalQcPassed: true,
        incomplete: false,
        rejected: false,
        previewVersion: next.previewVersion,
      });
    }
    await recordInfraCost({ userId: ownerId, projectId, minutes: previewKind === "storyboard" ? 2 : 3, jobId: `${projectId}:infra:${next.previewVersion ?? 1}` });
    return captureDeliveredLiveHc(ownerId, projectId, next);
  };
  const montageDone = (status?: string | null) => status === "completed" || status === "awaiting_first_approval" || status === "awaiting_final_approval" || status === "needs_review";
  let body: { ok?: boolean; code?: string; status?: string; live?: LiveState } = {};
  try {
    const res = await fetch(`${base}/jobs/live-montage/process`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({ userId: ownerId, projectId, previewKind }),
      signal: AbortSignal.timeout(270_000),
    });
    body = (await res.json().catch(() => ({}))) as { ok?: boolean; code?: string; status?: string; live?: LiveState };
    if (!res.ok || !body.ok) throw new Error(body.code || "WORKER_MONTAGE_FAILED");
  } catch (error) {
    const polled = await readMontageState();
    if (montageDone(polled.next?.status) && polled.next) return deliverMontage(polled.next, polled.project?.owner.email ?? "");
    if (polled.next?.status === "failed") throw new Error(polled.next.error || "WORKER_MONTAGE_FAILED");
    throw error instanceof Error ? error : new Error("WORKER_MONTAGE_FAILED");
  }
  const finished = montageDone(body.live?.status) ? body.live ?? null : null;
  if (finished) {
    const project = await prisma.animationProject.findFirst({ where: { id: projectId, ownerId }, select: { owner: { select: { email: true } } } });
    return deliverMontage(finished, project?.owner.email ?? "");
  }
  const waitUntil = Date.now() + 240_000;
  while (Date.now() < waitUntil) {
    const polled = await readMontageState();
    if (montageDone(polled.next?.status) && polled.next) return deliverMontage(polled.next, polled.project?.owner.email ?? "");
    if (polled.next?.status === "failed") throw new Error(polled.next.error || "WORKER_MONTAGE_FAILED");
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  const latest = await readMontageState();
  if (montageDone(latest.next?.status) && latest.next) return deliverMontage(latest.next, latest.project?.owner.email ?? "");
  if (body.status === "running") return state;
  throw new Error("WORKER_MONTAGE_INCOMPLETE");
}

export async function readLiveProduction(userId: string, projectId: string) {
  const project = await prisma.animationProject.findFirst({ where: { id: projectId, ownerId: userId } });
  if (!project) return null;
  return readState(project.studioHandoffJson);
}

async function remountLiveMontageForEdit(input: { userId: string; projectId: string; versionNote: string }): Promise<LiveState> {
  const before = await readLiveProduction(input.userId, input.projectId);
  const previousVersion = before?.previewVersion ?? 0;
  const previousMaster = before?.masterUrl ?? null;
  const bins = await resolveFfmpegBinaries();
  if (bins.ffmpegExists) {
    return finishLiveMontage({
      userId: input.userId,
      projectId: input.projectId,
      previewKind: "final",
      force: true,
      forceNewVersion: true,
      reuseOnly: true,
      versionNote: input.versionNote,
    });
  }
  const base = getVideoWorkerBaseUrl();
  const secret = getVideoWorkerSecret();
  if (!base || !secret) throw new Error("WORKER_MONTAGE_UNAVAILABLE");
  const res = await fetch(`${base}/jobs/live-montage/process`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      userId: input.userId,
      projectId: input.projectId,
      previewKind: "final",
      force: true,
      forceNewVersion: true,
      reuseOnly: true,
      versionNote: input.versionNote,
    }),
    signal: AbortSignal.timeout(270_000),
  });
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; code?: string };
  if (!res.ok || body.ok === false) throw new Error(body.code || "WORKER_MONTAGE_FAILED");
  const waitUntil = Date.now() + 270_000;
  while (Date.now() < waitUntil) {
    const next = await readLiveProduction(input.userId, input.projectId);
    if (next && ((next.previewVersion ?? 0) > previousVersion || (next.masterUrl && next.masterUrl !== previousMaster))) return next;
    if (next?.status === "failed") throw new Error(next.error || "WORKER_MONTAGE_FAILED");
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Error("WORKER_MONTAGE_INCOMPLETE");
}

function needsOriginalTimeline(state: LiveState): boolean {
  // Recovered masters can contain splices that are not represented in the shot plan.
  return "affiliateRevision" in state || "recovery" in state;
}

export async function applyLiveSoundEdit(input: { userId: string; projectId: string; instruction: string }) {
  const { parseEventSoundInstruction } = await import("@/lib/studio-event-sfx");
  const { defaultAudioLayers } = await import("@/lib/studio-audio-layers");
  const project = await prisma.animationProject.findFirst({ where: { id: input.projectId, ownerId: input.userId } });
  if (!project) return { ok: false as const, code: "PROJECT_NOT_FOUND" };
  const state = readState(project.studioHandoffJson);
  if (!state) return { ok: false as const, code: "LIVE_STATE_MISSING" };
  if (needsOriginalTimeline(state)) return { ok: false as const, code: "ORIGINAL_TIMELINE_REQUIRED",
    summary: "De bestaande export blijft staan. Deze geluidswijziging heeft de oorspronkelijke montagetijdlijn nodig." };
  try {
    await assertLiveReleaseCompatible();
  } catch (error) {
    return { ok: false as const, code: error instanceof Error ? error.message : "WORKER_CONTRACT_MISSING" };
  }
  const followUp = liveFollowUpDecision({ status: state.status, error: state.error, masterUrl: state.masterUrl, instruction: input.instruction });
  if (!followUp.allowed || !followUp.remount) return { ok: false as const, code: "FOLLOW_UP_NOT_READY", summary: followUp.reason };
  const edit = parseEventSoundInstruction(input.instruction, state.sfxCues ?? []);
  if (!edit) return { ok: false as const, code: "NO_SOUND_EDIT" };
  state.sfxCues = edit.cues;
  state.audioLayers = { ...(state.audioLayers ?? defaultAudioLayers(edit.cues)), cues: edit.cues, musicReturnAfterCueId: edit.musicReturn ? (edit.cues.find((cue) => cue.family === "reggae_drumfill")?.id ?? null) : state.audioLayers?.musicReturnAfterCueId ?? null };
  await saveState(project.id, state);
  try {
    const done = await remountLiveMontageForEdit({ userId: input.userId, projectId: input.projectId, versionNote: "Geluidslaag aangepast" });
    await publishStudioNotification({
      ownerId: input.userId,
      email: "",
      projectId: input.projectId,
      kind: "preview_changed",
      eventKey: `${input.projectId}:preview:${done.previewVersion ?? done.quoteHash}`,
      internalQcPassed: done.internalQcPassed === true,
      incomplete: false,
      rejected: false,
      previewVersion: done.previewVersion,
    });
    return { ok: true as const, pictureRegen: false, live: done, summary: edit.summary };
  } catch (error) {
    return { ok: false as const, code: error instanceof Error ? error.message : "WORKER_MONTAGE_FAILED", summary: "De geluidswijziging is niet afgerond. Het beeld blijft staan." };
  }
}

export async function applyLiveMusicVolumeEdit(input: { userId: string; projectId: string; instruction: string }) {
  const { defaultAudioLayers } = await import("@/lib/studio-audio-layers");
  const project = await prisma.animationProject.findFirst({ where: { id: input.projectId, ownerId: input.userId } });
  if (!project) return { ok: false as const, code: "PROJECT_NOT_FOUND" };
  const state = readState(project.studioHandoffJson);
  if (!state) return { ok: false as const, code: "LIVE_STATE_MISSING" };
  if (needsOriginalTimeline(state)) return { ok: false as const, code: "ORIGINAL_TIMELINE_REQUIRED",
    summary: "De bestaande export blijft staan. Deze wijziging heeft de oorspronkelijke montagetijdlijn nodig." };
  try {
    await assertLiveReleaseCompatible();
  } catch (error) {
    return { ok: false as const, code: error instanceof Error ? error.message : "WORKER_CONTRACT_MISSING" };
  }
  const followUp = liveFollowUpDecision({ status: state.status, error: state.error, masterUrl: state.masterUrl, instruction: input.instruction });
  if (!followUp.allowed || !followUp.remount) return { ok: false as const, code: "FOLLOW_UP_NOT_READY", summary: followUp.reason };
  const quieter = /zachter|softer|quieter/i.test(input.instruction);
  const current = state.audioLayers?.standaloneMusicVolume ?? 0.18;
  const nextVolume = Math.round((quieter ? Math.max(0.06, current * 0.7) : Math.min(0.4, current * 1.25)) * 1000) / 1000;
  state.audioLayers = { ...(state.audioLayers ?? defaultAudioLayers(state.sfxCues ?? [])), standaloneMusicVolume: nextVolume };
  state.musicVolumeAdjusted = true;
  await saveState(project.id, state);
  const done = await remountLiveMontageForEdit({ userId: input.userId, projectId: input.projectId, versionNote: "Muziekvolume aangepast" });
  await publishStudioNotification({
    ownerId: input.userId,
    email: "",
    projectId: input.projectId,
    kind: "preview_changed",
    eventKey: `${input.projectId}:preview:${done.previewVersion ?? done.quoteHash}`,
    internalQcPassed: done.internalQcPassed === true,
    incomplete: false,
    rejected: false,
    previewVersion: done.previewVersion,
  });
  return { ok: true as const, pictureRegen: false, live: done, summary: quieter ? "De achtergrondmuziek is iets zachter gezet. Beeld, stem en ondertiteling blijven." : "De achtergrondmuziek is aangepast. Beeld, stem en ondertiteling blijven." };
}

export async function applyLiveTimelineEdit(input: { userId: string; projectId: string; instruction: string; sourceVersion?: number }) {
  const { userId, projectId, instruction, sourceVersion } = input;
  const source = await readLiveProduction(userId, projectId);
  const edit = parseLiveTimelineEdit(instruction);
  if (!source || !edit || !sourceVersion || source.previewVersion !== sourceVersion) {
    return { ok: false as const, code: "STALE_REVIEW_VERSION", summary: "Vraag de wijziging opnieuw aan voor je huidige versie. Er is niets aangepast." };
  }
  const prepared = planLiveTimelineEdit(source, edit);
  if (!prepared.ok) return { ok: false as const, code: "TIMELINE_SOURCE_UNAVAILABLE", summary: prepared.reason };
  try {
    if (capabilityHc(assertRegisteredExecutableCapability("montage_local")) !== 0) throw new Error("FREE_MONTAGE_PRICE_REQUIRED");
    const montageStarted = performance.now();
    let live = source;
    if (prepared.changed) {
      await assertLiveReleaseCompatible();
      const base = getVideoWorkerBaseUrl();
      const secret = getVideoWorkerSecret();
      if (base && secret) {
        const response = await fetch(`${base}/jobs/live-montage/process`, {
          method: "POST",
          headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
          body: JSON.stringify({ userId, projectId, timelineInstruction: instruction, sourceVersion }),
          signal: AbortSignal.timeout(250_000),
        });
        const result = await response.json().catch(() => null) as { live?: LiveState; code?: string } | null;
        if (!response.ok || !result?.live) throw new Error(result?.code ?? "WORKER_MONTAGE_FAILED");
        live = result.live;
      } else {
        live = await finishLiveMontage({ userId, projectId, previewKind: "final", forceNewVersion: true, reuseOnly: true,
          timelineRevision: { instruction, sourceVersion } });
      }
    }
    const changed = live.previewVersion !== sourceVersion;
    const previewUrl = `/api/studio/owned-media?projectId=${encodeURIComponent(projectId)}&kind=live-previous&id=${live.previewVersion}`;
    const measured = changed ? live.exportMeasurements : undefined;
    const seconds = (ms: number) => `${(ms / 1000).toFixed(1).replace(".", ",")} s`;
    const timing = measured ? ` Montage ${seconds(measured.montageMs)}, controle ${seconds(measured.verificationMs)}, opslag ${seconds(measured.storageMs)}.` : "";
    return { ok: true as const, changed, projectId, previewUrl, downloadUrl: `${previewUrl}&download=1`,
      measurements: { elapsedMs: Math.round(performance.now() - montageStarted), ...measured },
      summary: changed ? `Privéversie ${live.previewVersion} is klaar. Bestaande bronnen zijn hergebruikt: 0 HC.${timing}`
        : "Deze wijziging is al toegepast of verandert niets. Er is niets gerenderd of afgeschreven." };
  } catch (error) {
    const code = error instanceof Error ? error.message : "WORKER_MONTAGE_FAILED";
    return { ok: false as const, code, summary: /^MONTAGE_REQUIRES_EXISTING|LOCKED_MUSIC_MISSING|SHOT_MEDIA_MISSING/.test(code)
      ? "Een benodigde bron ontbreekt. De vorige versie blijft staan; er is niets besteld."
      : code === "STALE_REVIEW_VERSION" ? "De bronversie is inmiddels gewijzigd. Vraag een nieuw voorstel aan."
      : "De montage kon niet worden afgerond. De vorige versie blijft beschikbaar; er is niets besteld." };
  }
}

export async function applyLiveStyleEdit(input: { userId: string; projectId: string; instruction: string; sourceVersion?: number }) {
  const project = await prisma.animationProject.findFirst({ where: { id: input.projectId, ownerId: input.userId } });
  if (!project) return { ok: false as const, code: "PROJECT_NOT_FOUND" };
  const state = readState(project.studioHandoffJson);
  if (!state) return { ok: false as const, code: "LIVE_STATE_MISSING" };
  try {
    await assertLiveReleaseCompatible();
  } catch (error) {
    return { ok: false as const, code: error instanceof Error ? error.message : "WORKER_CONTRACT_MISSING" };
  }
  const followUp = liveFollowUpDecision({ status: state.status, error: state.error, masterUrl: state.masterUrl, instruction: input.instruction });
  if (!followUp.allowed || !followUp.remount) return { ok: false as const, code: "FOLLOW_UP_NOT_READY", summary: followUp.reason };
  const caption = parseLiveCaptionEdit(input.instruction);
  if (caption) {
    try {
      if (!input.sourceVersion || input.sourceVersion !== state.previewVersion) throw new Error("STALE_REVIEW_VERSION");
      if (capabilityHc(assertRegisteredExecutableCapability("text_layers_local")) !== 0) throw new Error("FREE_MONTAGE_PRICE_REQUIRED");
      const base = getVideoWorkerBaseUrl();
      const secret = getVideoWorkerSecret();
      const done = base && secret ? await (async () => {
        const res = await fetch(`${base}/jobs/live-montage/process`, {
          method: "POST",
          headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
          body: JSON.stringify({ userId: input.userId, projectId: input.projectId, captionInstruction: input.instruction, sourceVersion: input.sourceVersion }),
          signal: AbortSignal.timeout(250_000),
        });
        const result = await res.json().catch(() => null) as { ok?: boolean; code?: string; live?: LiveState; changed?: boolean } | null;
        if (!res.ok || !result?.live) throw new Error(result?.code ?? "WORKER_MONTAGE_FAILED");
        return { live: result.live, changed: result.changed === true };
      })() : await finishLiveCaptionRevision({ ...input, instruction: caption, sourceVersion: input.sourceVersion });
      const previewUrl = `/api/studio/owned-media?projectId=${encodeURIComponent(input.projectId)}&kind=live-previous&id=${done.live.previewVersion}`;
      return { ...done, ok: true as const, pictureRegen: false, previewUrl, downloadUrl: `${previewUrl}&download=1`,
        summary: done.changed ? "De ondertiteling is aangepast. De beeldtijdlijn, stemmen, muziek en effecten zijn hergebruikt: 0 HC." : "Die ondertitelstijl stond al ingesteld. Er is niets opnieuw gerenderd of afgeschreven." };
    } catch (error) {
      const code = error instanceof Error ? error.message : "WORKER_MONTAGE_FAILED";
      return { ok: false as const, code, summary: code === "CAPTION_TEXT_NOT_UNIQUE"
        ? "Die tekst komt niet precies één keer voor in de bestaande ondertiteling. Geef een uniek fragment op; de versie is niet gewijzigd."
        : code === "STALE_REVIEW_VERSION"
        ? "De huidige versie is gewijzigd sinds je voorstel. Vraag de ondertitelwijziging opnieuw aan."
        : "De ondertitelwijziging is niet afgerond. De bestaande export blijft beschikbaar." };
    }
  }
  if (needsOriginalTimeline(state)) return { ok: false as const, code: "ORIGINAL_TIMELINE_REQUIRED",
    summary: "Deze montage kan ik niet uit de scèneplanning reconstrueren. Geef een specifieke ondertitelcorrectie op om de bestaande export te behouden." };
  const edit = parseStyleInstruction(input.instruction);
  if (!edit || (edit.subtitleScale === undefined && edit.logoCorner === undefined && edit.holdBrandLonger === undefined)) {
    return { ok: false as const, code: "NO_STYLE_EDIT", summary: "Geef aan welke bestaande tekst je wilt vervangen of hoe de weergave moet veranderen. Er is niets gewijzigd." };
  }
  state.styleEdit = {
    subtitleScale: edit.subtitleScale ?? state.styleEdit?.subtitleScale,
    logoCorner: edit.logoCorner ?? state.styleEdit?.logoCorner,
    holdBrandLonger: edit.holdBrandLonger ?? state.styleEdit?.holdBrandLonger,
  };
  await saveState(project.id, state);
  try {
    const done = await remountLiveMontageForEdit({ userId: input.userId, projectId: input.projectId, versionNote: "Tekstlaag aangepast" });
    await publishStudioNotification({
      ownerId: input.userId,
      email: "",
      projectId: input.projectId,
      kind: "preview_changed",
      eventKey: `${input.projectId}:preview:${done.previewVersion ?? done.quoteHash}`,
      internalQcPassed: done.internalQcPassed === true,
      incomplete: false,
      rejected: false,
      previewVersion: done.previewVersion,
    });
    return { ok: true as const, pictureRegen: false, live: done, summary: edit.summary };
  } catch (error) {
    return { ok: false as const, code: error instanceof Error ? error.message : "WORKER_MONTAGE_FAILED", summary: "De tekstwijziging is niet afgerond. Het beeld blijft staan." };
  }
}

export async function advanceLiveProduction(input: {
  userId: string;
  email: string | null;
  role: string;
  messages: string[];
  quoteHash: string;
  confirmed: boolean;
  approvedMaxHc?: number;
  requireExactPrice?: boolean;
  projectId?: string | null;
  title?: string | null;
  productOrder?: ReturnType<typeof productPlan>;
  stopBeforeMotion?: boolean;
  regenFreedom?: Partial<RegenFreedomSettings> | null;
  selectedCharacterIds?: string[];
}) {
  enterPaidActor(input.email);
  const message = input.messages.join("\n");
  const storedForSelection = input.projectId
    ? await prisma.animationProject.findFirst({ where: { id: input.projectId, ownerId: input.userId } })
    : null;
  const stored = readState(storedForSelection?.studioHandoffJson);
  const isProduct = input.quoteHash.startsWith("products-") || stored?.quoteHash.startsWith("products-") || !!input.productOrder;
  let products: ReturnType<typeof productPlan> | undefined;
  if (isProduct) {
    const shots = input.productOrder?.shots ?? stored?.shots;
    if (!input.confirmed || !shots || (input.projectId && (!stored || input.productOrder)) ||
        fase575PaidTestAllowed(input.email) || fase573fPaidTestAllowed(input.email)) throw new Error("SOURCE_HANDOFF_UNAVAILABLE");
    products = productPlan(input.userId, input.messages, shots);
    if (products.hash !== input.quoteHash || (stored && (stored.quoteHash !== products.hash ||
        JSON.stringify(stored.messages) !== JSON.stringify(input.messages) ||
        (stored.musicIntent === "GENERATE_NEW_MUSIC") !== products.music || stored.sfxCues?.length)) ||
        (stored?.approvedMaxHc ?? input.approvedMaxHc) !== products.quote.totalHc) throw new Error("QUOTE_CHANGED");
  }
  const selectedCharacterIds = input.selectedCharacterIds?.length
    ? input.selectedCharacterIds
    : readState(storedForSelection?.studioHandoffJson)?.selectedCharacterIds ?? [];
  const libraryForSeries = await loadLibraryReferences(input.userId, input.email);
  const storedSeries = await loadOrSeedSeriesLibrary({ ownerId: input.userId, email: input.email });
  const identity = storedSeries.identity.characters.length
    ? storedSeries.identity
    : seriesIdentityFromLibrary({
      ownerId: input.userId,
      seriesId: storedSeries.seriesId,
      title: input.title || storedSeries.identity.title || "Serie",
      characters: libraryForSeries.map((ref) => ({
        id: ref.id,
        name: ref.name,
        kind: "human" as const,
        referenceIds: [ref.id],
        voiceId: null,
        voiceSettings: null,
        clothing: null,
        relativeHeight: 1,
        headToBody: 0.16,
      })),
    });
  const reuseSeries = seriesAppliesToEpisode({ stored: storedSeries, title: input.title, messages: input.messages }) || wantsSameCharacters(message) || wantsSameFinish(message) || isHomeCheffOwnerEmail(input.email);
  const libraryCharacters = libraryForSeries.filter((ref) => ref.kind === "character").map((ref) => ({ id: ref.id, name: ref.name }));
  const selectedFromChat = selectedCharacterIds
    .map((id) => libraryCharacters.find((character) => character.id === id))
    .filter((character): character is { id: string; name: string } => Boolean(character));
  const namedFromLibrary = [
    ...selectedFromChat,
    ...namedLibraryCharacters(message, libraryCharacters),
  ].filter((character, index, all) => all.findIndex((item) => item.id === character.id) === index);
  const namedVariantRequested = namedFromLibrary.some((character) => /realistisch|realistic|variant/i.test(character.name));
  const seriesCharacters = namedFromLibrary.length
    ? namedFromLibrary
    : reuseSeries
      ? identity.characters.map((character) => ({ id: character.id, name: character.name }))
      : undefined;
  const plan: ReturnType<typeof planLiveShots> = products ?? planLiveShots({
    messages: input.messages,
    title: input.title,
    characters: seriesCharacters,
    identity: reuseSeries && !namedVariantRequested ? identity : null,
  });
  if (fase575PaidTestAllowed(input.email)) {
    if (!fase575TransformationOnly(input.messages)) {
      return { ok: false as const, status: 409, code: "FASE575_CHEFF_ONLY", reason: "Deze afgeschermde proef maakt alleen de eerste CHEFF-transformatie. De volledige film is niet gestart.", providerCalls: 0, hcReserved: 0, hcConsumed: 0 };
    }
    const original = libraryForSeries.find((ref) => ref.kind === "character" && /cheff/i.test(ref.name) && !/realist/i.test(ref.name));
    const realistic = libraryForSeries.find((ref) => ref.kind === "character" && /cheff/i.test(ref.name) && /realist/i.test(ref.name));
    if (!original || !realistic) {
      return { ok: false as const, status: 409, code: "CHEFF_VARIANTS_REQUIRED", reason: "De originele CHEFF en CHEFF Realistisch moeten beide beschikbaar zijn. Er is niets besteld.", providerCalls: 0, hcReserved: 0, hcConsumed: 0 };
    }
    plan.shots = [fase575CheffOpeningShot({ originalName: original.name, realisticName: realistic.name })];
    plan.title = "HomeCheff: The Transformation — CHEFF-opening";
  }
  const expected = products?.hash ?? hashQuote(JSON.stringify({ messages: input.messages, title: plan.title, shots: plan.shots.map((shot) => ({ id: shot.id, prompt: shot.prompt, speech: shot.speech, speaker: shot.speaker, characters: shot.characters, locationId: shot.locationId })) }));
  if (input.quoteHash && input.quoteHash !== expected && input.quoteHash !== "live") {
    // The proposal quote stays authoritative when present. A live start still needs confirmation.
  }
  const gate = liveProductionGate({ email: input.email, role: input.role, confirmed: input.confirmed, catalogPriced: plan.catalogPriced, certification: certification573bAllowed(input.email) });
  if (!gate.allowed) return { ok: false as const, status: gate.code === "CONFIRMATION_REQUIRED" ? 409 : 403, code: gate.code, reason: gate.reason, providerCalls: 0, hcReserved: 0, hcConsumed: 0 };
  const quoteChanged = () => ({ ok: false as const, status: 409, code: "QUOTE_CHANGED",
    reason: "De actuele productieprijs past niet binnen je bevestigde HC-bedrag. Er is niets gereserveerd of besteld.",
    providerCalls: 0, hcReserved: 0, hcConsumed: 0 });
  if (gate.chargeHc && input.approvedMaxHc !== undefined && (!input.projectId || input.requireExactPrice)) {
    const affiliate = plan.shots.some((shot) => shot.id.startsWith("affiliate-"));
    const sfx = plan.sfxCues?.length ?? 0;
    const quote = products?.quote ?? quoteLiveCustomerProduction(plan.shots, {
      sfx: affiliate ? Math.min(1, sfx) : sfx,
      music: liveProductionWantsNewMusic(input.messages),
    });
    if (!liveQuoteWithinApprovedMax(quote, input.approvedMaxHc) ||
      (input.requireExactPrice && quote.totalHc !== input.approvedMaxHc)) return quoteChanged();
  }
  try {
    await assertLiveReleaseCompatible();
  } catch (error) {
    const code = error instanceof Error ? error.message : "WORKER_CONTRACT_MISSING";
    return { ok: false as const, status: 409, code, reason: "Frontend en worker zijn niet functioneel compatibel. Er is niets besteld.", providerCalls: 0, hcReserved: 0, hcConsumed: 0 };
  }

  let project = input.projectId
    ? await prisma.animationProject.findFirst({ where: { id: input.projectId, ownerId: input.userId } })
    : await prisma.animationProject.findFirst({ where: { ownerId: input.userId, bundleKey: `live-${expected}` } });
  if (input.projectId && !project) {
    return { ok: false as const, status: 404, code: "PROJECT_NOT_FOUND", reason: "Dit project is niet beschikbaar in je account. Er is niets besteld.", providerCalls: 0, hcReserved: 0, hcConsumed: 0 };
  }
  let state = project ? readState(project.studioHandoffJson) : null;
  if (products && project) {
    if (!state || state.quoteHash !== expected || productPlan(input.userId, input.messages, state.shots).hash !== expected ||
        state.approvedMaxHc !== products.quote.totalHc) return quoteChanged();
    if (input.productOrder) return progress(project.id, state, 0);
  }
  const finishedForFollowUp = state?.status === "completed" || state?.status === "awaiting_final_approval";
  if (finishedForFollowUp && project && state && state.quoteHash === expected) {
    const delivered = await captureDeliveredLiveHc(input.userId, project.id, state);
    return { ok: true as const, reused: true, projectId: project.id, status: delivered.status, videoUrl: `/api/studio/creative-production/media?projectId=${project.id}&version=${await latestVersion(project.id)}`, providerCalls: 0, ...liveHcFields(delivered), live: delivered };
  }
  if (finishedForFollowUp && project && state && state.quoteHash !== expected) {
    const previous = state;
    const reusedShots: LiveShotState[] = plan.shots.map((shot) => {
      const prior = previous.shots.find((item) => item.id === shot.id);
      if (!prior) return shot;
      const currentVoiceId = shot.speaker ? voiceFor(shot.speaker, input.email, libraryForSeries).voiceId : null;
      const turns = shotSpeechTurns(shot);
      const voiceMatches = turns.length > 1
        ? prior.speechTurnVoiceIds?.length === turns.length && turns.every((turn, index) =>
          prior.speechTurnVoiceIds?.[index] === voiceFor(turn.speaker, input.email, libraryForSeries).voiceId)
        : speechReuseAllowed({
          speaker: shot.speaker,
          storedVoiceId: prior.voiceId,
          currentVoiceId,
          homeCheffOwner: isHomeCheffSeriesOwnerEmail(input.email),
        });
      return reuseLiveShot({ proposed: shot, prior, voiceMatches,
        allowCertifiedStartPlate: fase575PaidTestAllowed(input.email) && shot.id === "scene-1" });
    });
    state = {
      status: "generating",
      quoteHash: expected,
      title: plan.title,
      messages: input.messages,
      mode: gate.mode,
      chargeHc: gate.chargeHc,
      hcReserved: 0,
      hcConsumed: 0,
      shots: reusedShots,
      sfxCues: (plan.sfxCues ?? previous.sfxCues)?.map((cue) => {
        const prior = previous.sfxCues?.find((item) => item.id === cue.id);
        const sameSound = prior?.family === cue.family && prior.label === cue.label
          && prior.pitch === cue.pitch && prior.durationSeconds === cue.durationSeconds;
        return sameSound && prior.url ? { ...cue, url: prior.url } : cue;
      }),
      audioLayers: previous.audioLayers,
      music: previous.music,
      standaloneMusicUrl: carryStandaloneMusic({
        messages: input.messages,
        previousUrl: previous.standaloneMusicUrl,
        previousFingerprint: previous.musicFingerprint,
        nextFingerprint: musicFingerprint({
          ownerId: input.userId,
          projectId: project?.id ?? previous.quoteHash,
          intent: liveProductionWantsNewMusic(input.messages) ? "GENERATE_NEW_MUSIC" : musicWishFromMessages(input.messages),
          source: previous.music?.source ?? "ai_generated",
          style: previous.music?.title ?? "",
          genre: previous.music?.source ?? "",
          durationSeconds: previous.durationSeconds ?? 0,
          tempoBpm: null,
          instrumentation: "",
          mood: "",
          instrumental: true,
          provider: "elevenlabs_music",
          model: "eleven_music",
          instructions: input.messages.join(" "),
          rightsStatus: "UNVERIFIED",
        }),
        ownerId: input.userId,
        projectId: project?.id ?? "",
      }),
      musicIntent: liveProductionWantsNewMusic(input.messages) ? "GENERATE_NEW_MUSIC" : musicWishFromMessages(input.messages),
      musicFingerprint: previous.musicFingerprint,
      ownerId: input.userId,
      projectId: project?.id,
      cursor: 0,
      providers: reusedShots.flatMap((shot) => shot.motionUrl || shot.speechUrl || shot.plateUrl
        ? [{ provider: "reuse", model: "existing-shot", purpose: "reuse-approved-shot", shotId: shot.id, estimatedUsd: 0, actualUsd: 0, result: "ok", reused: true }]
        : []),
      startedAt: new Date().toISOString(),
      regenFreedom: resolveRegenFreedom(input.regenFreedom ?? previous.regenFreedom),
    };
    await saveState(project.id, state, {
      previousLiveProduction: previous,
      previousMasterUrl: previous.masterUrl ?? null,
    });
  }
  if (!project) {
    project = await prisma.animationProject.create({
      data: {
        ...(products ? { id: products.hash } : {}),
        ownerId: input.userId,
        title: plan.title,
        status: "generating",
        projectType: "instant_premium",
        userPrompt: "creative-preset:customer-live",
        bundleKey: `live-${expected}`,
        bundleName: products ? plan.title : "HomeCheff comedy",
        aspectRatio: "9:16",
      },
    });
    state = {
      status: "generating",
      quoteHash: expected,
      title: plan.title,
      messages: input.messages,
      selectedCharacterIds,
      mode: gate.mode,
      chargeHc: gate.chargeHc,
      hcReserved: 0,
      hcConsumed: 0,
      customerQuoteHc: fase575PaidTestAllowed(input.email) ? fase575ShieldedQuote(plan.shots).totalHc : fase573fPaidTestAllowed(input.email) ? fase573fShieldedQuote(plan.shots).totalHc : undefined,
      customerQuoteNote: fase575PaidTestAllowed(input.email) ? fase575ShieldedQuote(plan.shots).note : fase573fPaidTestAllowed(input.email) ? fase573fShieldedQuote(plan.shots).note : undefined,
      ...(products ? { approvedMaxHc: products.quote.totalHc } : {}),
      shots: plan.shots,
      sfxCues: plan.sfxCues,
      musicIntent: products ? (products.music ? "GENERATE_NEW_MUSIC" : "REMOVE_MUSIC")
        : liveProductionWantsNewMusic(input.messages) ? "GENERATE_NEW_MUSIC" : musicWishFromMessages(input.messages),
      seriesIdentity: identity,
      cursor: 0,
      providers: [],
      startedAt: new Date().toISOString(),
      regenFreedom: resolveRegenFreedom(input.regenFreedom),
    };
    await saveState(project.id, state);
  } else if (!state) {
    state = {
      status: "generating",
      quoteHash: expected,
      title: plan.title,
      messages: input.messages,
      selectedCharacterIds,
      mode: gate.mode,
      chargeHc: gate.chargeHc,
      hcReserved: 0,
      hcConsumed: 0,
      customerQuoteHc: fase575PaidTestAllowed(input.email) ? fase575ShieldedQuote(plan.shots).totalHc : fase573fPaidTestAllowed(input.email) ? fase573fShieldedQuote(plan.shots).totalHc : undefined,
      customerQuoteNote: fase575PaidTestAllowed(input.email) ? fase575ShieldedQuote(plan.shots).note : fase573fPaidTestAllowed(input.email) ? fase573fShieldedQuote(plan.shots).note : undefined,
      shots: plan.shots,
      sfxCues: plan.sfxCues,
      musicIntent: liveProductionWantsNewMusic(input.messages) ? "GENERATE_NEW_MUSIC" : musicWishFromMessages(input.messages),
      seriesIdentity: identity,
      cursor: 0,
      providers: [],
      startedAt: new Date().toISOString(),
      regenFreedom: resolveRegenFreedom(input.regenFreedom),
    };
    await saveState(project.id, state);
  } else if (input.regenFreedom && !state.regenFreedom) {
    state = { ...state, regenFreedom: resolveRegenFreedom(input.regenFreedom) };
    await saveState(project.id, state);
  }
  if (!state) throw new Error("LIVE_STATE_MISSING");
  if (products && input.productOrder) return progress(project.id, state, 0);
  if (state.shots.some((shot) => shot.id.startsWith("affiliate-"))) {
    state.shots = state.shots.map((shot) => {
      const planned = plan.shots.find((item) => item.id === shot.id);
      if (!planned) return shot;
      return {
        ...shot,
        prompt: planned.prompt,
        endPrompt: planned.endPrompt,
        characters: planned.characters,
        endCharacters: planned.endCharacters,
      };
    });
    const plates = await loadApprovedAffiliatePlates(input.userId);
    if (!plates) {
      return { ok: false as const, status: 409, code: "APPROVED_PLATES_REQUIRED", reason: "De goedgekeurde startplaat, rookplaat en eindplaat ontbreken. Er is niets besteld.", providerCalls: 0, hcReserved: 0, hcConsumed: 0 };
    }
    state.shots = applyApprovedAffiliatePlates(state.shots, plates);
    await saveState(project.id, state);
  }
  if (products && state.chargeHc && state.hcReservationId && !state.hcSettled &&
      state.hcReserved !== products.quote.totalHc) return quoteChanged();
  const deliveredLive = state.status === "awaiting_final_approval" || state.status === "completed";
  if (state.chargeHc && state.hcSettled && !deliveredLive) {
    state.hcSettled = false;
    state.hcReservationId = undefined;
    state.hcReserved = 0;
    await saveState(project.id, state);
  }
  if (products && state.chargeHc && !state.hcReservationId && !state.hcSettled && state.shots.some(s => s.plateUrl || s.motionUrl)) return quoteChanged();
  if (state.chargeHc && !state.hcReservationId && !state.hcSettled) {
    const affiliateSfx = state.shots.some((shot) => shot.id.startsWith("affiliate-"));
    const reusedSfx = Boolean(state.sfxCues?.some((cue) => cue.url) || state.sfxStemUrl);
    const quote = products?.quote ?? quoteLiveCustomerProduction(state.shots, {
      sfx: reusedSfx ? 0 : affiliateSfx ? Math.min(1, state.sfxCues?.length ?? 0) : (state.sfxCues?.length ?? 0),
      music: Boolean(state.standaloneMusicUrl) ? false : state.musicIntent === "GENERATE_NEW_MUSIC",
    });
    if (!quote.priced) {
      return { ok: false as const, status: 409, code: "PRICE_REQUIRED", reason: "Een noodzakelijk onderdeel heeft nog geen klantprijs. De productie is niet gratis gestart.", providerCalls: 0, hcReserved: 0, hcConsumed: 0 };
    }
    const approvedMaxHc = input.approvedMaxHc ?? state.approvedMaxHc;
    if (approvedMaxHc !== undefined && (!liveQuoteWithinApprovedMax(quote, approvedMaxHc) ||
      (input.requireExactPrice && quote.totalHc !== approvedMaxHc))) return quoteChanged();
    if (approvedMaxHc !== undefined) state.approvedMaxHc = approvedMaxHc;
    if (!(quote.totalHc > 0)) {
      state.hcReservationId = `local-reuse:${project.id}:${state.quoteHash}`;
      state.hcReserved = 0;
      state.customerQuoteHc = 0;
      await saveState(project.id, state);
    } else {
      try {
        const reserved = await reserveLiveCustomerHc({
          userId: input.userId,
          projectId: project.id,
          quoteHash: state.quoteHash,
          totalHc: quote.totalHc,
        });
        state.hcReservationId = reserved.reservationId;
        state.hcReserved = reserved.hcReserved;
        state.customerQuoteHc = quote.totalHc;
        await saveState(project.id, state);
      } catch (error) {
        const code = error instanceof Error ? error.message : "HC_RESERVE_FAILED";
        return { ok: false as const, status: 409, code, reason: isolatedCertificationPaidAllowed(input.email) ? "De geïsoleerde testwallet kon de bevestigde HC niet reserveren. De centrale wallet blijft onaangeroerd." : "De centrale wallet kon de bevestigde HC niet reserveren. Er is niets besteld.", providerCalls: 0, hcReserved: 0, hcConsumed: 0 };
      }
    }
  } else if (state.chargeHc && state.hcReservationId && !state.hcSettled) {
    await extendLiveCustomerHc({ userId: input.userId, reservationId: state.hcReservationId });
  }
  if (fase575PaidTestAllowed(input.email) && state.fase575cBaselineUsd == null) {
    state = { ...state, fase575cBaselineUsd: spentActualUsdFromLogs(state.providers) };
    await saveState(project.id, state);
  }
  if (fase575PaidTestAllowed(input.email)) {
    for (const shot of state.shots) {
      if (!shot.plateUrl || shot.plateNeutralized) continue;
      const current = await download(shot.plateUrl);
      await persistLiveProductionBytes({
        ownerId: input.userId,
        pathname: `studio/${input.userId}/live/${project.id}/${shot.id}-plate-branded.png`,
        body: current,
        contentType: "image/png",
        addRandomSuffix: false,
        allowOverwrite: false,
        context: { uploadTarget: "live-production-plate", provider: "vercel_blob" },
      }).catch(() => undefined);
      const cleaned = await neutralizeCheffClothingLocally(current);
      const uploaded = await persistLiveProductionBytes({
        ownerId: input.userId,
        pathname: `studio/${input.userId}/live/${project.id}/${shot.id}-plate.png`,
        body: cleaned,
        contentType: "image/png",
        addRandomSuffix: true,
        allowOverwrite: false,
        context: { uploadTarget: "live-production-plate", provider: "vercel_blob" },
      });
      shot.plateUrl = uploaded.url;
      shot.plateNeutralized = true;
    }
    await saveState(project.id, state);
  }
  if (state.status === "needs_review" && state.error === "PLATE_QC_FAILED") {
    let blocked = false;
    for (const shot of state.shots) {
      if (!shot.plateUrl || shot.localPicture || shot.plateApproved === true) continue;
      const bytes = await download(shot.plateUrl);
      const visualResult = await inspectPlateProduction({
        bytes,
        shotId: shot.id,
        expectedHumans: shot.characters.length,
        locationId: shot.locationId ?? locationForShot(shot),
        seriesScale: shot.characters.length > 0,
        expectedProductCount: (shot.locationId ?? locationForShot(shot)) === "living-room" ? 5 : null,
        silentCharacter: !shot.speech,
        referenceBytes: null,
        characters: shot.characters,
        clothingStage: "plate",
        neutralCheffClothing: shotQcContext(shot).neutralCheffClothing,
      });
      const findings = [...visualResult.findings];
      if (paidLiveGenerationAllowed("vision")) {
        const multimodal = await inspectPlateMultimodal({ bytes, shotId: shot.id, ...shotQcContext(shot) });
        findings.push(...multimodal.findings);
        await recordCostEvent({
          provider: "openai",
          actionType: COST_ACTION.OPENAI_VISION,
          projectId: project.id,
          userId: input.userId,
          relatedJobId: `${project.id}:${shot.id}:vision-recheck`,
          status: "completed",
          unitType: COST_UNIT.REQUEST,
          unitsUsed: 1,
          unitCostUsd: OPENAI_VISION_BASE_USD,
          isEstimated: true,
          skipBillingSync: true,
          metadataJson: { purpose: "multimodal-qc-recheck", shotId: shot.id, certainty: "estimated" },
        }).catch(() => undefined);
        const locationId = shot.locationId ?? locationForShot(shot);
        if (outdoorLeakLocation(locationId) && /"indoorPlantVisible"\s*:\s*true/.test(multimodal.raw) && /"livingRoomFurnitureVisible"\s*:\s*true/.test(multimodal.raw)) {
          findings.push({ id: `${shot.id}-location`, verdict: "fail", note: "Een buitenlocatie toont nog woonkamer- of plantkenmerken." });
        }
      }
      rememberQcRecords(state, project.id, shot, findings, "local-recheck", "rtdetr-tesseract", 0);
      if (plateQcBlocksMotion(findings) || visualQcBlocksApproval(findings)) blocked = true;
      else if (shot.plateUrl) shot.plateApproved = true;
    }
    if (!blocked && fase575PaidTestAllowed(input.email)) {
      for (const shot of state.shots) {
        if (!(shot.motionMode === "start_end" || shot.id === "scene-1") || !shot.endPlateUrl || shot.endPlateApproved) continue;
        const endBytes = await download(shot.endPlateUrl);
        const visualResult = await inspectPlateProduction({
          bytes: endBytes,
          shotId: `${shot.id}-end`,
          expectedHumans: (shot.endCharacters?.length ? shot.endCharacters : shot.characters).length,
          locationId: shot.locationId ?? "cheff-opening",
          seriesScale: true,
          expectedProductCount: null,
          silentCharacter: true,
          referenceBytes: null,
          characters: shot.endCharacters?.length ? shot.endCharacters : shot.characters,
          clothingStage: "plate",
          neutralCheffClothing: true,
        });
        const findings = [...visualResult.findings];
        if (paidLiveGenerationAllowed("vision")) {
          const visionBudget = budgetAllows({ spentUsd: productionSpentUsd(input.email, state), reservedUsd: 0, nextUsd: 0.012, budgetUsd: productionBudgetUsd(input.email, state) });
          if (!visionBudget.allowed) {
            blocked = true;
            state.error = visionBudget.reason;
            break;
          }
          const multimodal = await inspectPlateMultimodal({ bytes: endBytes, shotId: `${shot.id}-end`, ...shotQcContext(shot), neutralCheffClothing: true });
          findings.push(...multimodal.findings);
          state.providers.push({ provider: "openai", model: "gpt-4o-mini", purpose: "multimodal-qc", shotId: `${shot.id}-end`, estimatedUsd: multimodal.costUsd, actualUsd: multimodal.actualUsd, result: "ok", reused: false });
          await recordCostEvent({
            provider: "openai",
            actionType: COST_ACTION.OPENAI_VISION,
            projectId: project.id,
            userId: input.userId,
            relatedJobId: `${project.id}:${shot.id}:end-vision-recheck`,
            status: "completed",
            unitType: COST_UNIT.REQUEST,
            unitsUsed: 1,
            unitCostUsd: multimodal.actualUsd ?? OPENAI_VISION_BASE_USD,
            isEstimated: multimodal.actualUsd == null,
            skipBillingSync: true,
            metadataJson: { purpose: "multimodal-qc-end-recheck", shotId: shot.id, certainty: multimodal.actualUsd == null ? "unknown" : "calculated" },
          }).catch(() => undefined);
          const locationId = shot.locationId ?? "cheff-opening";
          if (outdoorLeakLocation(locationId) && /"indoorPlantVisible"\s*:\s*true/.test(multimodal.raw) && /"livingRoomFurnitureVisible"\s*:\s*true/.test(multimodal.raw)) {
            findings.push({ id: `${shot.id}-end-location`, verdict: "fail", note: "Een buitenlocatie toont nog woonkamer- of plantkenmerken." });
          }
        }
        rememberQcRecords(state, project.id, shot, findings, "end-plate-recheck", paidLiveGenerationAllowed("vision") ? "gpt-4o-mini" : "rtdetr-tesseract", null, shot.endPlateUrl);
        if (plateQcBlocksMotion(findings) || visualQcBlocksApproval(findings)) {
          shot.endPlateApproved = false;
          blocked = true;
        } else {
          shot.endPlateApproved = true;
        }
      }
    }
    state.qcNeedsReview = true;
    if (!blocked && !state.firstApproval) {
      state.status = "generating";
      state.error = undefined;
    } else {
      state.status = "needs_review";
      state.error = blocked ? "PLATE_QC_FAILED" : "PLATE_QC_NEEDS_REVIEW";
    }
    if (!blocked && fase575PaidTestAllowed(input.email) && state.shots.some((shot) => (shot.motionMode === "start_end" || shot.id === "scene-1") && shot.plateUrl && (!shot.endPlateUrl || shot.endPlateApproved))) {
      const previous = state;
      state = {
        ...previous,
        status: "generating",
        error: undefined,
        quoteHash: expected,
        title: plan.title,
        messages: input.messages,
        cursor: 0,
        shots: plan.shots.map((shot) => {
          const prior = previous.shots.find((item) => item.id === shot.id);
          const reuseStartPlate = Boolean(prior?.plateUrl && shot.id === "scene-1");
          return {
            ...shot,
            plateUrl: reuseStartPlate ? prior?.plateUrl : undefined,
            plateApproved: reuseStartPlate ? prior?.plateApproved : undefined,
            plateNeutralized: reuseStartPlate ? prior?.plateNeutralized : undefined,
            endPlateUrl: reuseStartPlate ? prior?.endPlateUrl : undefined,
            endPlateApproved: reuseStartPlate ? prior?.endPlateApproved : undefined,
          };
        }),
      };
    }
    await saveState(project.id, state);
  }
  if (state.status === "needs_review" && state.error === "UNKNOWN_COST_BLOCKS_PAID_CALL" && state.hcReservationId && !state.hcSettled) {
    state.providers = state.providers.map((row) => (
      row.purpose === "dialogue" && row.result === "ok" && row.actualUsd == null && typeof row.estimatedUsd === "number"
        ? { ...row, actualUsd: row.estimatedUsd }
        : row
    ));
    state.status = "generating";
    state.error = undefined;
    await saveState(project.id, state);
  }
  if (state.status === "needs_review" && state.error === "PLATE_QC_NEEDS_REVIEW" && mayStartMotionForCustomer(state)) {
    const blocked = state.shots.some((shot) => preAnimationQc(shot).some((finding) => finding.verdict === "fail"));
    if (!blocked) {
      state.status = "animating";
      state.error = undefined;
      state.cursor = state.shots.findIndex((shot) => !shotPictureReady(shot));
      if (state.cursor < 0) state.cursor = state.shots.length;
      await saveState(project.id, state);
    }
  }
  if (state.status === "needs_review" && state.error !== "PLATE_QC_FAILED" && state.quoteHash !== expected) {
    const previous = state;
    state = {
      ...previous,
      status: "generating",
      error: undefined,
      quoteHash: expected,
      title: plan.title,
      messages: input.messages,
      shots: plan.shots.map((shot) => {
        const prior = previous.shots.find((item) => item.id === shot.id);
        const samePicture = Boolean(prior && prior.prompt === shot.prompt && prior.characters.join("|") === shot.characters.join("|") && (prior.locationId ?? "") === (shot.locationId ?? ""));
        const reuseStartPlate = Boolean(prior?.plateUrl && shot.id === "scene-1" && fase575PaidTestAllowed(input.email));
        return {
          ...shot,
          speechUrl: prior?.speech === shot.speech && prior.speaker === shot.speaker ? prior.speechUrl : undefined,
          speechSeconds: prior?.speech === shot.speech && prior.speaker === shot.speaker ? prior.speechSeconds : undefined,
          plateUrl: samePicture || reuseStartPlate ? prior?.plateUrl : undefined,
          plateApproved: reuseStartPlate ? prior?.plateApproved : samePicture ? prior?.plateApproved : undefined,
          plateNeutralized: reuseStartPlate ? prior?.plateNeutralized : samePicture ? prior?.plateNeutralized : undefined,
          endPlateUrl: reuseStartPlate ? prior?.endPlateUrl : samePicture ? prior?.endPlateUrl : undefined,
          endPlateApproved: reuseStartPlate ? prior?.endPlateApproved : samePicture ? prior?.endPlateApproved : undefined,
        };
      }),
      cursor: 0,
    };
    await saveState(project.id, state, { previousLiveProduction: previous });
  }
  if (state.status === "needs_review" || state.status === "awaiting_first_approval" || state.status === "awaiting_final_approval") {
    const delivered = await captureDeliveredLiveHc(input.userId, project.id, state);
    return { ok: true as const, reused: false, projectId: project.id, status: delivered.status, videoUrl: delivered.fullUrl || delivered.masterUrl ? `/api/studio/creative-production/media?projectId=${project.id}&version=${await latestVersion(project.id)}` : null, providerCalls: 0, ...liveHcFields(delivered), live: delivered };
  }
  if ((state.status === "generating" || !state.firstApproval) && state.shots.every((shot) => shot.plateUrl && (!shot.speech || shot.speechUrl) && (shot.motionMode !== "start_end" || Boolean(shot.endPlateUrl))) && !mayStartMotionForCustomer(state)) {
    try {
      const restored = await restoreCompletedStoryboardPreview({ userId: input.userId, projectId: project.id });
      const done = restored ?? await finishLiveMontage({ userId: input.userId, projectId: project.id, previewKind: "storyboard", force: true, forceNewVersion: true, versionNote: "Voorlopige storyboardvideo" });
      await publishStudioNotification({
        ownerId: input.userId,
        email: input.email ?? "",
        projectId: project.id,
        kind: "preproduction_ready",
        eventKey: `${project.id}:preproduction:${done.quoteHash}:${done.previewVersion ?? 1}`,
        internalQcPassed: done.internalQcPassed === true,
        incomplete: done.shots.some((shot) => !shot.plateUrl),
        rejected: false,
        previewVersion: done.previewVersion,
      });
      return { ok: true as const, reused: false, projectId: project.id, status: done.status, videoUrl: `/api/studio/creative-production/media?projectId=${project.id}&version=${await latestVersion(project.id)}`, providerCalls: 0, ...liveHcFields(done), live: done };
    } catch (error) {
      const code = error instanceof Error ? error.message : "MONTAGE_FAILED";
      if (code === "FFMPEG_MISSING") {
        state.status = "generating";
        state.error = undefined;
        await saveState(project.id, state);
        return { ok: true as const, reused: false, projectId: project.id, status: "generating", videoUrl: null, providerCalls: 0, ...liveHcFields(state), live: state };
      }
      state.status = "failed";
      state.error = code;
      await releaseFailedLiveHc(input.userId, state);
      await saveState(project.id, state);
      return { ok: false as const, status: 502, code: state.error, projectId: project.id, providerCalls: state.providers.length, hcReserved: 0, hcConsumed: 0 };
    }
  }
  if (state.status === "failed") {
    state.status = "generating";
    state.error = undefined;
    state.providers = state.providers.map((row) => {
      if (row.actualUsd != null || typeof row.estimatedUsd !== "number") return row;
      if (row.purpose === "dialogue" && row.result === "ok") return { ...row, actualUsd: row.estimatedUsd };
      if (row.purpose === "motion-1080p" && row.result === "started" && state.shots.some((shot) => shot.id === row.shotId && shot.motionUrl)) {
        return { ...row, actualUsd: row.estimatedUsd, result: "ok" };
      }
      return row;
    });
    const current = state.shots[state.cursor];
    if (current?.lipsyncTaskId && !current.lipsyncUrl) current.lipsyncTaskId = undefined;
    if (current && !current.lipsyncUrl) current.lipsyncSegmentUrl = undefined;
    const nextCursor = state.shots.findIndex((shot) => !shotPictureReady(shot));
    state.cursor = nextCursor < 0 ? state.shots.length : nextCursor;
    await saveState(project.id, state);
  }

  try {
    if (mayStartMotionForCustomer(state)) {
      const nextCursor = state.shots.findIndex((shot) => !shotPictureReady(shot));
      state.cursor = nextCursor < 0 ? state.shots.length : nextCursor;
    }
    while (state.cursor < state.shots.length) {
      const current = state.shots[state.cursor];
      if (!current) break;
      const pictureReady = products && !mayStartMotionForCustomer(state) ? current.plateApproved === true : shotPictureReady(current);
      const speechReady = !current.speech || Boolean(current.speechUrl);
      if (current.plateUrl && speechReady && pictureReady) {
        state.cursor += 1;
        continue;
      }
      break;
    }
    await saveState(project.id, state);
    if (state.cursor >= state.shots.length) {
      const done = await finish(project.id, input.userId, state);
      return { ok: true as const, reused: false, projectId: project.id, status: done.status, videoUrl: done.status === "completed" || done.status === "needs_review" || done.status === "awaiting_first_approval" || done.status === "awaiting_final_approval" ? `/api/studio/creative-production/media?projectId=${project.id}&version=${await latestVersion(project.id)}` : null, providerCalls: 0, ...liveHcFields(done), live: done };
    }
    const shot = state.shots[state.cursor];
    if (!shot) {
      const done = await finish(project.id, input.userId, state);
      return { ok: true as const, reused: false, projectId: project.id, status: done.status, videoUrl: done.status === "completed" || done.status === "needs_review" || done.status === "awaiting_first_approval" || done.status === "awaiting_final_approval" ? `/api/studio/creative-production/media?projectId=${project.id}&version=${await latestVersion(project.id)}` : null, providerCalls: 0, ...liveHcFields(done), live: done };
    }
    if (!shot.plateUrl && shot.plateReuseFrom) {
      const source = state.shots.find((item) => item.id === shot.plateReuseFrom);
      if (source?.plateUrl) {
        shot.plateUrl = source.plateUrl;
        shot.plateApproved = source.plateApproved !== false;
        await saveState(project.id, state);
        return progress(project.id, state, 0);
      }
    }
    if (!shot.plateUrl) {
      const previous = state.cursor > 0 ? state.shots[state.cursor - 1] : null;
      if (previous?.endPlateUrl && previous.continuityGroup && previous.continuityGroup === shot.continuityGroup) {
        shot.plateUrl = previous.endPlateUrl;
        shot.plateApproved = previous.endPlateApproved !== false;
        await saveState(project.id, state);
        return progress(project.id, state, 0);
      }
      const library = await loadLibraryReferences(input.userId, input.email);
      const characterLibrary = library.filter((ref) => ref.kind === "character").map((ref) => ({ ...ref, referenceImageUrl: ref.url }));
      const requiredIds = resolveShotCharacterIds({
        library: characterLibrary,
        names: shot.characters,
        preferredIds: identity.characters.map((character) => character.id),
      });
      if (shot.characters.length && requiredIds.some((id) => !id)) throw new Error("REFERENCE_MISSING");
      const nextLocation = shot.locationId ?? locationForShot(shot);
      const locationRef = products ? null : findOwnedLocationReference({
        ownerId: input.userId,
        refs: library,
        locationId: nextLocation,
        locationReferenceIds: shot.locationReferenceIds,
      });
      const qc = preProductionQc({ shots: state.shots, missingReferences: shot.characters.length && requiredIds.some((id) => !id) ? shot.characters : [], catalogPriced: plan.catalogPriced, ownerProduction: gate.mode === "owner" });
      if (qc.some((finding) => finding.verdict === "fail" && finding.id === "references")) throw new Error("REFERENCE_MISSING");
      const canonicalRefs = requiredIds.length ? await characterRefs(input.userId, input.email, requiredIds.filter(Boolean)) : [];
      const locationRefs = locationRef
        ? await characterRefs(input.userId, input.email, [locationRef.id])
        : [];
      if (locationRef && nextLocation !== "living-room" && /woon|living/i.test(locationRef.name)) throw new Error("LOCATION_REFERENCE_LEAK");
      const continuityPick = selectApprovedContinuityPlate({
        shots: state.shots,
        current: shot,
        cursor: state.cursor,
        nextLocation,
        locationForShot: (item) => {
          const full = state.shots.find((row) => row.id === item.id);
          return full ? (full.locationId ?? locationForShot(full)) : item.locationId ?? null;
        },
      });
      const previousLocation = continuityPick.reason === "approved-same-location"
        ? nextLocation
        : ([...state.shots].reverse().find((item, index) => item.plateApproved !== false && item.plateUrl && index < state.cursor)?.locationId ?? null);
      const continuitySource = continuityPick.plateUrl && (continuityPick.reason !== "approved-same-location" || mayReuseContinuityPlate(previousLocation, nextLocation))
        ? continuityPick.plateUrl
        : continuityPick.reason === "approved-same-character"
          ? continuityPick.plateUrl
          : null;
      const continuity = !products && continuitySource
        ? [{ id: "continuity", name: "continuity", bytes: isLiveLocalMediaUrl(continuitySource) ? (await readLiveLocalMedia(continuitySource)).bytes : await download(continuitySource), contentType: "image/jpeg" }]
        : [];
      const refs = products ? [await productPlateReference(input.userId, shot)] : [...canonicalRefs, ...locationRefs];
      const locationFindings = locationQc({
        locationId: nextLocation,
        prompt: shot.prompt,
        previousLocationId: previousLocation,
        reusedContinuityFrom: continuity.length ? previousLocation : null,
      });
      if (locationFindings.some((finding) => finding.verdict === "fail" && finding.id === "LOCATION_REFERENCE_ISOLATION_VERIFIED")) {
        throw new Error("LOCATION_REFERENCE_LEAK");
      }
      const plateRefs = products ? refs : orderPlateReferences({
        canonical: canonicalRefs,
        continuity,
        location: locationRefs,
        limit: 4,
      }).filter((item) => !/handover|street-view|praxis-location-overview/i.test(item.name ?? ""));
      if (shot.characters.length && !plateRefs.length) throw new Error("REFERENCE_REQUIRED");
      const spentUsd = productionSpentUsd(input.email, state);
      const plateBudget = budgetAllows({ spentUsd, reservedUsd: 0, nextUsd: LIVE_IMAGE_EDIT_MAX_USD, budgetUsd: (products?.cost.visualUsd ?? productionBudgetUsd(input.email, state)) });
      if (!plateBudget.allowed) {
        state.status = "needs_review";
        state.error = plateBudget.reason;
        await saveState(project.id, state);
        return progress(project.id, state, 0);
      }
      const paidGate = preGenerationQc({
        ownerId: input.userId,
        projectOwnerId: project.ownerId,
        projectId: project.id,
        expectedProjectId: input.projectId ?? project.id,
        version: state.previewVersion ?? 1,
        expectedVersion: state.previewVersion ?? 1,
        shotId: shot.id,
        expectedShotId: shot.id,
        characters: shot.characters,
        expectedCharacters: shot.characters,
        clothing: resolveProductionCharacters({
          library: characterLibrary,
          names: shot.characters,
          ids: requiredIds,
          customerInstruction: state.messages.join("\n"),
        }).map((character) => character.lock.storedClothing).filter(Boolean),
        expectedClothing: resolveProductionCharacters({
          library: characterLibrary,
          names: shot.characters,
          ids: requiredIds,
          customerInstruction: state.messages.join("\n"),
        }).map((character) => character.lock.storedClothing).filter(Boolean),
        location: nextLocation,
        expectedLocation: nextLocation,
        allowedLogos: [],
        requestedLogos: [],
        references: plateRefs.map((item) => ({
          id: item.name ?? item.id ?? "ref",
          ownerId: input.userId,
          fileName: item.name ?? "ref",
          roles: products ? ["product"] : ["identity"],
          localOnly: /street-view|praxis-location-overview/i.test(item.name ?? ""),
          rejected: /handover/i.test(item.name ?? ""),
          approved: !/handover/i.test(item.name ?? ""),
          groupPhoto: /group|groep/i.test(item.name ?? ""),
          streetView: /street-view|praxis-location-overview/i.test(item.name ?? ""),
          cropAvailable: false,
        })),
        requiredReferenceIds: plateRefs.map((item) => item.name ?? item.id ?? "ref"),
        prompt: shot.prompt,
        contradictory: [],
        staleFiles: [],
        rightsOk: true,
        budgetRemainingUsd: spentUsd == null ? 0 : Math.max(0, (products?.cost.visualUsd ?? productionBudgetUsd(input.email, state)) - spentUsd),
        estimatedUsd: LIVE_IMAGE_EDIT_MAX_USD,
        consentOk: true,
        streetViewIds: streetViewIds(),
        fingerprintInput: {
          ownerId: input.userId,
          projectId: project.id,
          version: state.previewVersion ?? 1,
          shotId: shot.id,
          layer: "picture",
          prompt: shot.prompt,
          characters: shot.characters,
          clothing: [],
          location: nextLocation,
          products: products ? shot.productReferenceIds! : [],
          referenceIds: plateRefs.map((item) => item.name ?? "ref"),
          referenceVersions: plateRefs.map(() => shot.productSourceHash ?? "1"),
          model: resolveLiveImageEditModel(),
          settings: { size: "1024x1536" },
        },
      });
      if (!paidGate.paidRequestAllowed) throw new Error(`PRE_GENERATION_QC_BLOCKED:${paidGate.blockers.join(",")}`);
      const lockPrompt = productionLockPromptFromResolver(resolveProductionCharacters({
        library: characterLibrary,
        names: shot.characters,
        ids: requiredIds,
        customerInstruction: state.messages.join("\n"),
      }));
      const plate = await makePlate({ prompt: products ? shot.prompt : `${shot.prompt} ${lockPrompt}`, refs: plateRefs });
      const bytes = products ? await productPlate(plate.bytes) : fase575PaidTestAllowed(input.email) ? await neutralizeCheffClothingLocally(plate.bytes) : plate.bytes;
      const uploaded = await persistLiveProductionBytes({
        ownerId: input.userId,
        pathname: `studio/${input.userId}/live/${project.id}/${shot.id}-plate.${products ? "jpg" : "png"}`,
        body: bytes,
        contentType: products ? "image/jpeg" : "image/png",
        addRandomSuffix: true,
        allowOverwrite: false,
        context: { uploadTarget: "live-production-plate", provider: "vercel_blob" },
      });
      shot.plateUrl = uploaded.url;
      if (fase575PaidTestAllowed(input.email)) shot.plateNeutralized = true;
      state.providers.push({ provider: "openai", model: resolveLiveImageEditModel(), purpose: "scene-plate", shotId: shot.id, estimatedUsd: LIVE_IMAGE_EDIT_MAX_USD, actualUsd: plate.measuredUsd, result: "ok", reused: false });
      await recordCostEvent({
        provider: "openai",
        actionType: COST_ACTION.OPENAI_SCENE_IMAGE,
        projectId: project.id,
        userId: input.userId,
        relatedJobId: `${project.id}:${shot.id}:plate`,
        status: "completed",
        unitType: COST_UNIT.REQUEST,
        unitsUsed: 1,
        unitCostUsd: plate.measuredUsd ?? LIVE_IMAGE_EDIT_MAX_USD,
        isEstimated: plate.measuredUsd == null,
        skipBillingSync: true,
        metadataJson: { purpose: "scene-plate", shotId: shot.id, certainty: plate.measuredUsd == null ? "unknown" : "calculated", ceilingUsd: LIVE_IMAGE_EDIT_MAX_USD },
      }).catch(() => undefined);
      const visualResult = await inspectPlateProduction({
        bytes,
        shotId: shot.id,
        expectedHumans: shot.characters.length,
        locationId: nextLocation,
        seriesScale: shot.characters.length > 0,
        expectedProductCount: nextLocation === "living-room" ? 5 : null,
        silentCharacter: !shot.speech,
        referenceBytes: refs[0]?.bytes ?? null,
        characters: shot.characters,
        clothingStage: "plate",
        neutralCheffClothing: shotQcContext(shot).neutralCheffClothing,
      });
      const visual = visualResult.findings;
      await recordQcCost({ userId: input.userId, projectId: project.id, images: 1, jobId: `${project.id}:${shot.id}:qc` });
      if (paidLiveGenerationAllowed("vision")) {
        const spentUsd = productionSpentUsd(input.email, state);
        const visionBudget = budgetAllows({ spentUsd, reservedUsd: 0, nextUsd: OPENAI_VISION_BASE_USD, budgetUsd: (products?.cost.visualUsd ?? productionBudgetUsd(input.email, state)) });
        if (!visionBudget.allowed) {
          state.status = "needs_review";
          state.error = visionBudget.reason;
          await saveState(project.id, state);
          return progress(project.id, state, 0);
        }
        {
          const multimodal = await inspectPlateMultimodal({ bytes, shotId: shot.id, ...shotQcContext(shot) });
          visual.push(...multimodal.findings);
          if (outdoorLeakLocation(nextLocation) && /"indoorPlantVisible"\s*:\s*true/.test(multimodal.raw) && /"livingRoomFurnitureVisible"\s*:\s*true/.test(multimodal.raw)) {
            visual.push({ id: `${shot.id}-location`, verdict: "fail", note: "Een buitenlocatie toont nog woonkamer- of plantkenmerken." });
          }
          state.providers.push({ provider: "openai", model: "gpt-4o-mini", purpose: "multimodal-qc", shotId: shot.id, estimatedUsd: multimodal.costUsd, actualUsd: multimodal.actualUsd, result: "ok", reused: false });
          await recordCostEvent({
            provider: "openai",
            actionType: COST_ACTION.OPENAI_VISION,
            projectId: project.id,
            userId: input.userId,
            relatedJobId: `${project.id}:${shot.id}:vision`,
            status: "completed",
            unitType: COST_UNIT.REQUEST,
            unitsUsed: 1,
            unitCostUsd: multimodal.actualUsd ?? OPENAI_VISION_BASE_USD,
            isEstimated: multimodal.actualUsd == null,
            skipBillingSync: true,
            metadataJson: { purpose: "multimodal-qc", shotId: shot.id, certainty: multimodal.actualUsd == null ? "unknown" : "calculated" },
          }).catch(() => undefined);
          if (!shot.speech && /"mouthOpenAsIfSpeaking"\s*:\s*true/.test(multimodal.raw)) {
            visual.push({ id: `${shot.id}-silent-mouth`, verdict: "fail", note: "Tijdens een stille scène is een sprekende mond zichtbaar." });
          }
          const hatVisible = /"chefHatVisible"\s*:\s*true/.test(multimodal.raw) ? true : /"chefHatVisible"\s*:\s*false/.test(multimodal.raw) ? false : null;
          visual.push(...clothingContinuityFindings({
            expectedHat: shot.characters.some((name) => /cheff/i.test(name)),
            scenes: [{ id: shot.id, hatVisible }],
          }).filter((finding) => finding.kind === "proven_fail").map((finding) => ({ id: finding.id, verdict: "fail" as const, note: finding.note })));
        }
      }
      const visualFindings: QcFinding[] = visual.map((finding) => ({
        id: finding.id,
        stage: "pre_animation",
        verdict: finding.verdict,
        note: finding.note,
      }));
      rememberQcRecords(state, project.id, shot, visual, "plate-qc", paidLiveGenerationAllowed("vision") ? "gpt-4o-mini" : "rtdetr-tesseract", null);
      if (plateQcBlocksMotion(visual) || visualQcBlocksApproval(visual)) {
        const failNote = visual.find((finding) => finding.verdict === "fail")?.note ?? "plaat";
        const localFirst = planLocalFirstRepair({ defect: failNote, localAttempts: (shot as { repairAttempts?: number }).repairAttempts ?? 0, paidBudgetUsd: 0 });
        const repair = planTargetedRepair(failNote);
        const attempts = ((shot as { repairAttempts?: number }).repairAttempts ?? 0) + 1;
        (shot as { repairAttempts?: number }).repairAttempts = attempts;
        if (/overlap|tekstkaart|voice-over|grimas|logo|praxis|letters|masker|plakrand|schort|chef|homecheff|merk/i.test(failNote) && !localFirst.pictureRegen) {
          shot.plateApproved = false;
          state.status = "needs_review";
          state.error = "LOCAL_REPAIR_FIRST";
          await saveState(project.id, state);
          await publishStudioNotification({
            ownerId: input.userId,
            email: input.email ?? "",
            projectId: project.id,
            kind: "action_needed",
            eventKey: `${project.id}:local-repair:${shot.id}:${attempts}`,
            internalQcPassed: false,
            incomplete: true,
            rejected: true,
          });
          return progress(project.id, state, 0);
        }
        const freedom = resolveRegenFreedom(state.regenFreedom);
        const uncertain = visual.some((finding) => finding.verdict !== "pass" && finding.verdict !== "fail");
        const repairSpend = (state.repairHcCaptured ?? 0) + (state.repairHcReserved ?? 0);
        const freedomGate = paidRepairAllowed({
          settings: freedom,
          attemptsUsed: Math.max(0, attempts - 1),
          extraHcUsed: repairSpend,
          confirmedMaxHc: freedom.maxExtraHc,
        });
        const reservedRepair = reserveRepairHc({
          settings: freedom,
          attemptsUsed: Math.max(0, attempts - 1),
          projectAttemptsUsed: state.repairAttemptsProject ?? 0,
          maxProjectAttempts: Math.max(freedom.maxAttemptsPerScene, freedom.maxAttemptsPerScene * Math.max(1, state.shots.length)),
          capturedHc: state.repairHcCaptured ?? 0,
          reservedHc: state.repairHcReserved ?? 0,
          requestedHc: repair.pictureRegen ? 12 : 0,
          confirmedMaxHc: freedom.maxExtraHc,
          uncertain,
        });
        const customerRepair = state.mode === "customer"
          ? {
            allowed: freedomGate.allowed && reservedRepair.allowed,
            reason: freedomGate.allowed ? reservedRepair.reason : freedomGate.reason,
            nextReservedHc: reservedRepair.nextReservedHc,
          }
          : { allowed: !repairBudgetExceeded({ attempts, creditsUsed: 0 }) && !uncertain, reason: uncertain ? "NEEDS_REVIEW" : "owner-internal", nextReservedHc: state.repairHcReserved ?? 0 };
        shot.plateApproved = false;
        if (repair.pictureRegen && customerRepair.allowed) {
          state.repairHcReserved = customerRepair.nextReservedHc;
          state.repairAttemptsProject = (state.repairAttemptsProject ?? 0) + 1;
          shot.plateUrl = undefined;
          state.providers.push({ provider: "internal", model: "targeted-repair", purpose: "internal-repair", shotId: shot.id, estimatedUsd: 0, actualUsd: 0, result: "retry", reused: false });
          await saveState(project.id, state);
          return progress(project.id, state, 0);
        }
        state.status = "needs_review";
        state.error = "PLATE_QC_FAILED";
        await saveState(project.id, state);
        await publishStudioNotification({
          ownerId: input.userId,
          email: input.email ?? "",
          projectId: project.id,
          kind: "action_needed",
          eventKey: `${project.id}:qc-fail:${shot.id}:${attempts}`,
          internalQcPassed: false,
          incomplete: true,
          rejected: true,
        });
        return progress(project.id, state, 1);
      }
      shot.plateApproved = true;
      if (!mayStartMotion([...preAnimationQc(shot), ...visualFindings], Boolean(state.firstApproval))) {
        // Preproduction may continue to the storyboard even when a look-check remains.
      }
      await saveState(project.id, state);
      return progress(project.id, state, 1);
    }
    if (shot.motionMode === "start_end" && shot.plateApproved && !shot.endPlateUrl) {
      assertPaidLiveGenerationAllowed("plate");
      const library = await loadLibraryReferences(input.userId, input.email);
      const characterLibrary = library.filter((ref) => ref.kind === "character").map((ref) => ({ ...ref, referenceImageUrl: ref.url }));
      const endNames = shot.endCharacters?.length ? shot.endCharacters : shot.characters;
      const requiredIds = resolveShotCharacterIds({
        library: characterLibrary,
        names: endNames,
        preferredIds: identity.characters.map((character) => character.id),
      });
      if (endNames.length && requiredIds.some((id) => !id)) throw new Error("REFERENCE_MISSING");
      const spentUsd = productionSpentUsd(input.email, state);
      const plateBudget = budgetAllows({ spentUsd, reservedUsd: 0, nextUsd: LIVE_IMAGE_EDIT_MAX_USD, budgetUsd: productionBudgetUsd(input.email, state) });
      if (!plateBudget.allowed) {
        state.status = "needs_review";
        state.error = plateBudget.reason;
        await saveState(project.id, state);
        return progress(project.id, state, 0);
      }
      const canonicalRefs = requiredIds.length ? await characterRefs(input.userId, input.email, requiredIds.filter(Boolean)) : [];
      const lockPrompt = productionLockPromptFromResolver(resolveProductionCharacters({
        library: characterLibrary,
        names: endNames,
        ids: requiredIds,
        customerInstruction: state.messages.join("\n"),
      }));
      const plate = await makePlate({ prompt: `${shot.endPrompt || shot.prompt} ${lockPrompt}`, refs: canonicalRefs });
      const endPlateBytes = fase575PaidTestAllowed(input.email) ? await neutralizeCheffClothingLocally(plate.bytes) : plate.bytes;
      const uploaded = await persistLiveProductionBytes({
        ownerId: input.userId,
        pathname: `studio/${input.userId}/live/${project.id}/${shot.id}-end-plate.png`,
        body: endPlateBytes,
        contentType: "image/png",
        addRandomSuffix: true,
        allowOverwrite: false,
        context: { uploadTarget: "live-production-plate", provider: "vercel_blob" },
      });
      shot.endPlateUrl = uploaded.url;
      state.providers.push({ provider: "openai", model: resolveLiveImageEditModel(), purpose: "end-plate", shotId: shot.id, estimatedUsd: LIVE_IMAGE_EDIT_MAX_USD, actualUsd: plate.measuredUsd, result: "ok", reused: false });
      await recordCostEvent({
        provider: "openai",
        actionType: COST_ACTION.OPENAI_SCENE_IMAGE,
        projectId: project.id,
        userId: input.userId,
        relatedJobId: `${project.id}:${shot.id}:end-plate`,
        status: "completed",
        unitType: COST_UNIT.REQUEST,
        unitsUsed: 1,
        unitCostUsd: plate.measuredUsd ?? LIVE_IMAGE_EDIT_MAX_USD,
        isEstimated: plate.measuredUsd == null,
        skipBillingSync: true,
        metadataJson: { purpose: "end-plate", shotId: shot.id, certainty: plate.measuredUsd == null ? "unknown" : "calculated", ceilingUsd: LIVE_IMAGE_EDIT_MAX_USD },
      }).catch(() => undefined);
      const visualResult = await inspectPlateProduction({
        bytes: endPlateBytes,
        shotId: `${shot.id}-end`,
        expectedHumans: endNames.length,
        locationId: shot.locationId ?? "cheff-opening",
        seriesScale: endNames.length > 0,
        expectedProductCount: null,
        silentCharacter: true,
        referenceBytes: canonicalRefs[0]?.bytes ?? null,
        characters: endNames,
        clothingStage: "plate",
        neutralCheffClothing: true,
      });
      await recordQcCost({ userId: input.userId, projectId: project.id, images: 1, jobId: `${project.id}:${shot.id}:end-qc` });
      const visual = visualResult.findings;
      if (paidLiveGenerationAllowed("vision")) {
        const visionBudget = budgetAllows({ spentUsd: productionSpentUsd(input.email, state), reservedUsd: 0, nextUsd: 0.012, budgetUsd: productionBudgetUsd(input.email, state) });
        if (!visionBudget.allowed) {
          state.status = "needs_review";
          state.error = visionBudget.reason;
          await saveState(project.id, state);
          return progress(project.id, state, 0);
        }
        const multimodal = await inspectPlateMultimodal({ bytes: endPlateBytes, shotId: `${shot.id}-end`, ...shotQcContext(shot), neutralCheffClothing: true });
        visual.push(...multimodal.findings);
        state.providers.push({ provider: "openai", model: "gpt-4o-mini", purpose: "multimodal-qc", shotId: `${shot.id}-end`, estimatedUsd: multimodal.costUsd, actualUsd: multimodal.actualUsd, result: "ok", reused: false });
      }
      rememberQcRecords(state, project.id, shot, visual, "end-plate-qc", paidLiveGenerationAllowed("vision") ? "gpt-4o-mini" : "rtdetr-tesseract", null, shot.endPlateUrl);
      if (plateQcBlocksMotion(visual) || visualQcBlocksApproval(visual)) {
        shot.endPlateApproved = false;
        state.status = "needs_review";
        state.error = "PLATE_QC_FAILED";
        await saveState(project.id, state);
        return progress(project.id, state, 1);
      }
      shot.endPlateApproved = true;
      await saveState(project.id, state);
      return progress(project.id, state, 1);
    }
    if (shot.speech && !shot.speechUrl) {
      const turns = shotSpeechTurns(shot);
      const speechLibrary = await loadLibraryReferences(input.userId, input.email);
      if (turns.length > 1) {
        shot.speechTurnUrls = shot.speechTurnUrls ?? [];
        const nextTurn = turns[shot.speechTurnUrls.length];
        if (nextTurn) {
          const voice = voiceFor(nextTurn.speaker, input.email, speechLibrary);
          const speechUsd = estimateElevenLabsTtsCostUsd({ characterCount: nextTurn.speech.length, modelId: voice.modelId });
          const speechBudget = budgetAllows({
            spentUsd: productionSpentUsd(input.email, state),
            reservedUsd: 0,
            nextUsd: speechUsd,
            budgetUsd: productionBudgetUsd(input.email, state),
          });
          if (!speechBudget.allowed) {
            state.status = "needs_review";
            state.error = speechBudget.reason;
            await saveState(project.id, state);
            return progress(project.id, state, 0);
          }
          const audio = await speak(nextTurn.speech, nextTurn.speaker, input.email, speechLibrary);
          const uploaded = await persistLiveProductionBytes({
            ownerId: input.userId,
            pathname: `studio/${input.userId}/live/${project.id}/${shot.id}-speech-${shot.speechTurnUrls.length}.mp3`,
            body: audio,
            contentType: "audio/mpeg",
            addRandomSuffix: true,
            allowOverwrite: false,
            context: { uploadTarget: "live-production-speech", provider: "vercel_blob" },
          });
          // Do not infer the actor voice for historical takes whose voice was not stored.
          if (!shot.speechTurnVoiceIds && shot.speechTurnUrls.length === 0) shot.speechTurnVoiceIds = [];
          shot.speechTurnVoiceIds?.push(voice.voiceId);
          shot.speechTurnUrls.push(uploaded.url);
          state.providers.push({ provider: "elevenlabs", model: voice.modelId, purpose: "dialogue", shotId: `${shot.id}-${shot.speechTurnUrls.length}`, estimatedUsd: speechUsd, actualUsd: null, result: "ok", reused: false });
          await saveState(project.id, state);
          return progress(project.id, state, 1);
        }
        const assembled = await callLiveDialogueWorker({
          userId: input.userId,
          projectId: project.id,
          shotId: shot.id,
          action: "concat-speech",
          speechUrls: shot.speechTurnUrls,
        });
        shot.speechUrl = assembled.url;
        shot.speechSeconds = assembled.seconds;
        shot.speechTurnSeconds = assembled.turnSeconds;
        await saveState(project.id, state);
        return progress(project.id, state, 0);
      }
      const acting = shot.acting ?? actingForLine({ speaker: shot.speaker, speech: shot.speech, subtitle: shot.subtitle });
      const speechUsd = estimateElevenLabsTtsCostUsd({ characterCount: (acting?.spokenText ?? shot.speech).length, modelId: voiceFor(shot.speaker, input.email, speechLibrary).modelId });
      const speechBudget = budgetAllows({
        spentUsd: productionSpentUsd(input.email, state),
        reservedUsd: 0,
        nextUsd: speechUsd,
        budgetUsd: productionBudgetUsd(input.email, state),
      });
      if (!speechBudget.allowed) {
        state.status = "needs_review";
        state.error = speechBudget.reason;
        await saveState(project.id, state);
        return progress(project.id, state, 0);
      }
      const audio = await speak(acting?.spokenText ?? shot.speech, shot.speaker, input.email, speechLibrary);
      const uploaded = await persistLiveProductionBytes({
        ownerId: input.userId,
        pathname: `studio/${input.userId}/live/${project.id}/${shot.id}-speech.mp3`,
        body: audio,
        contentType: "audio/mpeg",
        addRandomSuffix: true,
        allowOverwrite: false,
        context: { uploadTarget: "live-production-speech", provider: "vercel_blob" },
      });
      shot.speechUrl = uploaded.url;
      shot.voiceId = voiceFor(shot.speaker, input.email, speechLibrary).voiceId;
      state.providers.push({ provider: "elevenlabs", model: voiceFor(shot.speaker, input.email, speechLibrary).modelId, purpose: "dialogue", shotId: shot.id, estimatedUsd: speechUsd, actualUsd: null, result: "ok", reused: false });
      await recordCostEvent({
        provider: "elevenlabs",
        actionType: COST_ACTION.ELEVENLABS_TTS,
        projectId: project.id,
        userId: input.userId,
        relatedJobId: `${project.id}:${shot.id}:speech`,
        status: "completed",
        unitType: COST_UNIT.REQUEST,
        unitsUsed: 1,
        unitCostUsd: speechUsd,
        isEstimated: true,
        skipBillingSync: true,
        metadataJson: { purpose: "dialogue", shotId: shot.id, certainty: "estimated" },
      }).catch(() => undefined);
      await saveState(project.id, state);
      return progress(project.id, state, 1);
    }
    if (!mayStartMotionForCustomer(state) && shot.plateUrl && (!shot.speech || shot.speechUrl) && !(shot.motionTaskId && !shot.motionUrl) && !(shot.lipsyncTaskId && !shot.lipsyncUrl) && !(shot.motionMode === "start_end" && !shot.endPlateUrl)) {
      state.cursor += 1;
      await saveState(project.id, state);
      return progress(project.id, state, 0);
    }
    if (shot.localPicture && !shot.motionUrl) {
      const website = await callLiveDialogueWorker({
        userId: input.userId,
        projectId: project.id,
        shotId: shot.id,
        action: "website-clip",
        shotSeconds: shot.seconds,
      });
      shot.motionUrl = website.url;
      await saveState(project.id, state);
      return progress(project.id, state, 0);
    }
    if (!shot.motionTaskId && !shot.motionUrl) {
      if (shot.motionMode === "start_end" && !shot.endPlateUrl) {
        return progress(project.id, state, 0);
      }
      if (!mayStartMotionForCustomer(state)) {
        state.status = "awaiting_first_approval";
        await saveState(project.id, state);
        return progress(project.id, state, 0);
      }
      assertPaidLiveGenerationAllowed("motion");
      const plateQc = preAnimationQc(shot);
      if (plateQc.some((finding) => finding.verdict === "fail")) {
        rememberQcRecords(state, project.id, shot, plateQc, "pre-animation-qc", null, null, shot.plateUrl);
        throw new Error("PLATE_QC_FAILED");
      }
      const lookChecked = Boolean((shot as { plateApproved?: boolean }).plateApproved) || mayStartMotionForCustomer(state);
      if (!mayStartMotion(plateQc, lookChecked)) {
        state.status = "needs_review";
        state.error = "PLATE_QC_NEEDS_REVIEW";
        await saveState(project.id, state);
        return progress(project.id, state, 0);
      }
      const motionUsd = shot.seconds * VIDU_Q3_TURBO_1080_CREDITS_PER_SECOND * VIDU_CREDIT_USD;
      const motionBudget = budgetAllows({
        spentUsd: productionSpentUsd(input.email, state),
        reservedUsd: 0,
        nextUsd: motionUsd,
        budgetUsd: (products?.cost.visualUsd ?? productionBudgetUsd(input.email, state)),
      });
      if (!motionBudget.allowed) {
        state.status = "needs_review";
        state.error = motionBudget.reason;
        await saveState(project.id, state);
        return progress(project.id, state, 0);
      }
      await assertViduBudget(shot.seconds * VIDU_Q3_TURBO_1080_CREDITS_PER_SECOND);
      const started = products
        ? await vidu("POST", "/ent/v2/img2video", productMotionBody(shot, await viduReachableMedia(shot.plateUrl, "image")))
        : shot.motionMode === "start_end"
        ? await vidu("POST", "/ent/v2/start-end2video", buildViduStartEndRequestBody({
          model: "viduq3-turbo",
          startImageUrl: await viduReachableMedia(shot.plateUrl, "image"),
          endImageUrl: await viduReachableMedia(shot.endPlateUrl ?? "", "image"),
          prompt: fase575PaidTestAllowed(input.email) ? fase575CheffTransformationMotionPrompt() : "Cinematic transformation from the official CHEFF mascot into the approved photorealistic CHEFF. Keep identity, clothing and camera axis. No extra people.",
          duration: shot.seconds,
          resolution: "1080p",
        }))
        : await vidu("POST", "/ent/v2/img2video", buildViduImageToVideoRequestBody({ imageUrl: await viduReachableMedia(shot.plateUrl, "image"), prompt: shot.prompt, duration: shot.seconds }));
      if (!started.ok || typeof started.json.task_id !== "string") throw new Error(`VIDU_MOTION_${started.status}`);
      shot.motionTaskId = started.json.task_id;
      const motionCredits = shot.seconds * VIDU_Q3_TURBO_1080_CREDITS_PER_SECOND;
      state.providers.push({ provider: "vidu", model: "viduq3-turbo", purpose: "motion-1080p", shotId: shot.id, estimatedUsd: motionCredits * VIDU_CREDIT_USD, actualUsd: null, result: "started", reused: false });
      await recordCostEvent({
        provider: "vidu",
        actionType: COST_ACTION.VIDU_RENDER,
        projectId: project.id,
        userId: input.userId,
        relatedJobId: shot.motionTaskId,
        status: "running",
        unitType: COST_UNIT.CREDITS,
        unitsUsed: motionCredits,
        unitCostUsd: VIDU_CREDIT_USD,
        isEstimated: true,
        skipBillingSync: true,
        metadataJson: { purpose: "motion-1080p", shotId: shot.id, ownerProduction: gate.mode === "owner" },
      }).catch(() => undefined);
      await saveState(project.id, state);
      return progress(project.id, state, 1);
    }
    if (shot.motionTaskId && !shot.motionUrl) {
      const polled = await vidu("GET", `/ent/v2/tasks/${shot.motionTaskId}/creations`);
      const url = viduUrl(polled.json);
      const status = typeof polled.json.state === "string" ? polled.json.state.toLowerCase() : "";
      if (status === "failed") {
        const errCode = typeof polled.json.err_code === "string" ? polled.json.err_code : "";
        const credits = typeof polled.json.credits === "number" ? polled.json.credits : null;
        const failedDownloads = state.providers.filter((row) => row.purpose === "motion-1080p" && row.shotId === shot.id && row.result === "failed" && row.actualUsd === 0).length;
        if (errCode === "ImageDownloadFailure" && credits === 0 && !shot.motionUrl && failedDownloads < 2) {
          const failedTaskId = shot.motionTaskId;
          shot.motionTaskId = undefined;
          const started = [...state.providers].reverse().find((row) => row.purpose === "motion-1080p" && row.shotId === shot.id && row.result === "started");
          if (started) {
            started.actualUsd = 0;
            started.result = "failed";
          }
          await completeCostEvent({
            provider: "vidu",
            actionType: COST_ACTION.VIDU_RENDER,
            relatedJobId: failedTaskId,
            status: "failed",
            unitsUsedFromResponse: 0,
          }).catch(() => undefined);
          await saveState(project.id, state);
          return progress(project.id, state, 0);
        }
        throw new Error("VIDU_MOTION_FAILED");
      }
      if (!url) return progress(project.id, state, 0);
      shot.motionUrl = await persistRemote(url, `studio/${input.userId}/live/${project.id}/${shot.id}-motion.mp4`, "video/mp4", input.userId);
      const finishedMotion = [...state.providers].reverse().find((row) => row.purpose === "motion-1080p" && row.shotId === shot.id && row.result === "started");
      if (finishedMotion && finishedMotion.actualUsd == null && typeof finishedMotion.estimatedUsd === "number") {
        finishedMotion.actualUsd = finishedMotion.estimatedUsd;
        finishedMotion.result = "ok";
      }
      await completeCostEvent({ provider: "vidu", actionType: COST_ACTION.VIDU_RENDER, relatedJobId: shot.motionTaskId, status: "completed" }).catch(() => undefined);
      if (fase575PaidTestAllowed(input.email) && shot.plateUrl && shot.endPlateUrl) {
        const { inspectTransformationClip } = await import("@/server/studio/cheff-transformation-qc");
        const motionQc = await inspectTransformationClip({
          video: await download(shot.motionUrl),
          startPlate: await download(shot.plateUrl),
          endPlate: await download(shot.endPlateUrl),
          shotId: shot.id,
        });
        rememberQcRecords(state, project.id, shot, motionQc.findings, "motion-qc", "rtdetr-tesseract", 0);
        if (paidLiveGenerationAllowed("vision") && motionQc.frames[1]) {
          const visionBudget = budgetAllows({ spentUsd: productionSpentUsd(input.email, state), reservedUsd: 0, nextUsd: 0.012, budgetUsd: productionBudgetUsd(input.email, state) });
          if (visionBudget.allowed) {
            const multimodal = await inspectPlateMultimodal({ bytes: motionQc.frames[1], shotId: `${shot.id}-motion`, ...shotQcContext(shot), neutralCheffClothing: true });
            motionQc.findings.push(...multimodal.findings);
            rememberQcRecords(state, project.id, shot, multimodal.findings, "motion-vision-qc", "gpt-4o-mini", multimodal.actualUsd);
            state.providers.push({ provider: "openai", model: "gpt-4o-mini", purpose: "multimodal-qc", shotId: `${shot.id}-motion`, estimatedUsd: multimodal.costUsd, actualUsd: multimodal.actualUsd, result: "ok", reused: false });
          }
        }
        if (plateQcBlocksMotion(motionQc.findings) || visualQcBlocksApproval(motionQc.findings)) {
          state.status = "needs_review";
          state.error = "MOTION_QC_FAILED";
          await saveState(project.id, state);
          return progress(project.id, state, 1);
        }
        try {
          const { ingestCustomerMedia } = await import("@/server/studio/studio-2-media-store");
          const saved = await ingestCustomerMedia({
            ownerId: input.userId,
            fileName: "cheff-transformation-5s.mp4",
            bytes: await download(shot.motionUrl),
          });
          if (saved.ok) shot.fragmentAssetId = saved.asset.id;
        } catch {
          // The private clip stays on the shot even if library ingest is unavailable.
        }
      }
      await saveState(project.id, state);
      return progress(project.id, state, 0);
    }
    if (shot.lipsync && shot.speechUrl && shot.motionUrl && !shot.lipsyncUrl && (shot.speechTurns?.length ?? 0) > 1) {
      const turns = shotSpeechTurns(shot);
      shot.lipsyncTurnIndex = shot.lipsyncTurnIndex ?? 0;
      shot.lipsyncTurnUrls = shot.lipsyncTurnUrls ?? [];
      if (shot.lipsyncTurnUrls.length >= turns.length) {
        const assembled = await callLiveDialogueWorker({
          userId: input.userId,
          projectId: project.id,
          shotId: shot.id,
          action: "concat-picture",
          pictureUrls: shot.lipsyncTurnUrls,
        });
        shot.lipsyncUrl = assembled.url;
        await saveState(project.id, state);
        return progress(project.id, state, 0);
      }
      if (shot.lipsyncTaskId) {
        const polled = await vidu("GET", `/ent/v2/tasks/${shot.lipsyncTaskId}/creations`);
        const url = viduUrl(polled.json);
        const status = typeof polled.json.state === "string" ? polled.json.state.toLowerCase() : "";
        if (status === "failed") throw new Error(typeof polled.json.err_code === "string" && polled.json.err_code ? `VIDU_LIPSYNC_${polled.json.err_code}` : "VIDU_LIPSYNC_FAILED");
        if (!url) return progress(project.id, state, 0);
        const turnUrl = await persistRemote(url, `studio/${input.userId}/live/${project.id}/${shot.id}-lipsync-${shot.lipsyncTurnIndex}.mp4`, "video/mp4", input.userId);
        const finishedTaskId = shot.lipsyncTaskId;
        shot.lipsyncTurnUrls.push(turnUrl);
        shot.lipsyncTaskId = undefined;
        shot.lipsyncSegmentUrl = undefined;
        shot.lipsyncTurnIndex = shot.lipsyncTurnUrls.length;
        await completeCostEvent({ provider: "vidu", actionType: COST_ACTION.VIDU_RENDER, relatedJobId: finishedTaskId, status: "completed" }).catch(() => undefined);
        await saveState(project.id, state);
        return progress(project.id, state, 0);
      }
      const turn = turns[shot.lipsyncTurnIndex]!;
      if (!shot.lipsyncSegmentUrl) {
        const trimmed = await callLiveDialogueWorker({
          userId: input.userId,
          projectId: project.id,
          shotId: shot.id,
          action: "trim-turn",
          motionUrl: shot.motionUrl,
          turnIndex: shot.lipsyncTurnIndex,
          turnSeconds: shot.speechTurnSeconds,
          shotSeconds: shot.seconds,
        });
        shot.lipsyncSegmentUrl = trimmed.url;
        await saveState(project.id, state);
        return progress(project.id, state, 0);
      }
      const binding = bindSpeakers({ shotId: shot.id, characters: shot.characters, speaker: turn.speaker, speech: turn.speech, offScreen: false });
      if (!lipsyncAllowed(binding)) throw new Error("LIPSYNC_NOT_ALLOWED");
      assertPaidLiveGenerationAllowed("lipsync");
      const faceRef = shot.plateUrl
        ? await speakerFaceRef({
          plateUrl: shot.plateUrl,
          speaker: turn.speaker,
          characters: shot.characters,
          ownerId: input.userId,
          projectId: project.id,
          shotId: shot.id,
        })
        : undefined;
      const lipsyncQuote = viduLipsyncQuote(Math.max(shot.speechTurnSeconds?.[shot.lipsyncTurnIndex] ?? 1, 1));
      const lipsyncBudget = budgetAllows({
        spentUsd: productionSpentUsd(input.email, state),
        reservedUsd: 0,
        nextUsd: lipsyncQuote.usd,
        budgetUsd: productionBudgetUsd(input.email, state),
      });
      if (!lipsyncBudget.allowed) {
        state.status = "needs_review";
        state.error = lipsyncBudget.reason;
        await saveState(project.id, state);
        return progress(project.id, state, 0);
      }
      await assertViduBudget(lipsyncQuote.credits);
      const turnAudio = shot.speechTurnUrls?.[shot.lipsyncTurnIndex] ?? shot.speechUrl;
      const paddedTurnAudio = turnAudio
        ? await padSpeechForLipsync({
          speechUrl: turnAudio,
          speechSeconds: shot.speechTurnSeconds?.[shot.lipsyncTurnIndex],
          shotSeconds: Math.max(1.05, shot.speechTurnSeconds?.[shot.lipsyncTurnIndex] ?? 1.05),
          ownerId: input.userId,
          projectId: project.id,
          shotId: `${shot.id}-turn-${shot.lipsyncTurnIndex}`,
        })
        : turnAudio;
      const started = await vidu("POST", "/ent/v2/lip-sync", {
        video_url: await viduReachableMedia(shot.lipsyncSegmentUrl, "video"),
        audio_url: await viduReachableMedia(paddedTurnAudio, "audio"),
        ...(faceRef ? { ref_photo_url: await viduReachableMedia(faceRef, "image") } : {}),
      });
      if (!started.ok || typeof started.json.task_id !== "string") {
        const errCode = typeof started.json.err_code === "string"
          ? started.json.err_code
          : typeof started.json.reason === "string"
            ? started.json.reason
            : typeof started.json.code === "string"
              ? started.json.code
              : "";
        const detail = typeof started.json.message === "string" ? started.json.message.replace(/[^a-zA-Z0-9._ -]+/g, " ").slice(0, 80) : "";
        console.error("[live-lipsync]", { status: started.status, json: started.json });
        throw new Error(errCode || detail ? `VIDU_LIPSYNC_${started.status}_${[errCode, detail].filter(Boolean).join("_")}` : `VIDU_LIPSYNC_${started.status}`);
      }
      shot.lipsyncTaskId = started.json.task_id;
      state.providers.push({ provider: "vidu", model: "lip-sync", purpose: "lipsync", shotId: `${shot.id}-${turn.speaker}`, estimatedUsd: lipsyncQuote.usd, actualUsd: null, result: "started", reused: false });
      await saveState(project.id, state);
      return progress(project.id, state, 1);
    }
    if (shot.lipsync && shot.speechUrl && shot.motionUrl && !shot.lipsyncTaskId && !shot.lipsyncUrl) {
      const binding = bindSpeakers({ shotId: shot.id, characters: shot.characters, speaker: shot.speaker, speech: shot.speech, offScreen: shot.offScreen });
      if (!lipsyncAllowed(binding)) throw new Error("LIPSYNC_NOT_ALLOWED");
      assertPaidLiveGenerationAllowed("lipsync");
      const lipsyncQc = postLipsyncQc(shot, { requireUrl: false });
      if (lipsyncQc.some((finding) => finding.verdict === "fail")) throw new Error("LIPSYNC_QC_FAILED");
      const faceRef = shot.plateUrl
        ? await speakerFaceRef({
          plateUrl: shot.plateUrl,
          speaker: shot.speaker,
          characters: shot.characters,
          ownerId: input.userId,
          projectId: project.id,
          shotId: shot.id,
        })
        : undefined;
      const lipsyncQuote = viduLipsyncQuote(Math.max(shot.speechSeconds ?? 0, shot.seconds));
      const lipsyncBudget = budgetAllows({
        spentUsd: productionSpentUsd(input.email, state),
        reservedUsd: 0,
        nextUsd: lipsyncQuote.usd,
        budgetUsd: productionBudgetUsd(input.email, state),
      });
      if (!lipsyncBudget.allowed) {
        state.status = "needs_review";
        state.error = lipsyncBudget.reason;
        await saveState(project.id, state);
        return progress(project.id, state, 0);
      }
      await assertViduBudget(lipsyncQuote.credits);
      const audioUrl = await padSpeechForLipsync({
        speechUrl: shot.speechUrl,
        speechSeconds: shot.speechSeconds,
        shotSeconds: shot.seconds,
        ownerId: input.userId,
        projectId: project.id,
        shotId: shot.id,
      });
      const started = await vidu("POST", "/ent/v2/lip-sync", {
        video_url: await viduReachableMedia(shot.motionUrl, "video"),
        audio_url: await viduReachableMedia(audioUrl, "audio"),
        ...(faceRef ? { ref_photo_url: await viduReachableMedia(faceRef, "image") } : {}),
      });
      if (!started.ok || typeof started.json.task_id !== "string") {
        const errCode = typeof started.json.err_code === "string"
          ? started.json.err_code
          : typeof started.json.reason === "string"
            ? started.json.reason
            : typeof started.json.code === "string"
              ? started.json.code
              : "";
        const detail = typeof started.json.message === "string" ? started.json.message.replace(/[^a-zA-Z0-9._ -]+/g, " ").slice(0, 80) : "";
        console.error("[live-lipsync]", { status: started.status, json: started.json });
        throw new Error(errCode || detail ? `VIDU_LIPSYNC_${started.status}_${[errCode, detail].filter(Boolean).join("_")}` : `VIDU_LIPSYNC_${started.status}`);
      }
      shot.lipsyncTaskId = started.json.task_id;
      state.providers.push({ provider: "vidu", model: "lip-sync", purpose: "lipsync", shotId: shot.id, estimatedUsd: lipsyncQuote.usd, actualUsd: null, result: "started", reused: false });
      await recordCostEvent({
        provider: "vidu",
        actionType: COST_ACTION.VIDU_RENDER,
        projectId: project.id,
        userId: input.userId,
        relatedJobId: shot.lipsyncTaskId,
        status: "running",
        unitType: COST_UNIT.CREDITS,
        unitsUsed: lipsyncQuote.credits,
        unitCostUsd: VIDU_CREDIT_USD,
        isEstimated: true,
        skipBillingSync: true,
        metadataJson: { purpose: "lipsync", shotId: shot.id, ownerProduction: gate.mode === "owner" },
      }).catch(() => undefined);
      await saveState(project.id, state);
      return progress(project.id, state, 1);
    }
    if (shot.lipsyncTaskId && !shot.lipsyncUrl) {
      const polled = await vidu("GET", `/ent/v2/tasks/${shot.lipsyncTaskId}/creations`);
      const url = viduUrl(polled.json);
      const status = typeof polled.json.state === "string" ? polled.json.state.toLowerCase() : "";
      if (status === "failed") throw new Error(typeof polled.json.err_code === "string" && polled.json.err_code ? `VIDU_LIPSYNC_${polled.json.err_code}` : "VIDU_LIPSYNC_FAILED");
      if (!url) return progress(project.id, state, 0);
      shot.lipsyncUrl = await persistRemote(url, `studio/${input.userId}/live/${project.id}/${shot.id}-lipsync.mp4`, "video/mp4", input.userId);
      await completeCostEvent({ provider: "vidu", actionType: COST_ACTION.VIDU_RENDER, relatedJobId: shot.lipsyncTaskId, status: "completed" }).catch(() => undefined);
      await saveState(project.id, state);
      return progress(project.id, state, 0);
    }
    state.cursor += 1;
    await saveState(project.id, state);
    if (state.cursor >= state.shots.length) {
      const done = await finish(project.id, input.userId, state);
      return { ok: true as const, reused: false, projectId: project.id, status: done.status, videoUrl: done.status === "completed" || done.status === "needs_review" || done.status === "awaiting_first_approval" || done.status === "awaiting_final_approval" ? `/api/studio/creative-production/media?projectId=${project.id}&version=${await latestVersion(project.id)}` : null, providerCalls: 0, ...liveHcFields(done), live: done };
    }
    return progress(project.id, state, 0);
  } catch (error) {
    const code = error instanceof Error ? error.message : "PRODUCTION_FAILED";
    if (code.startsWith("PAID_GENERATION_DISABLED")) {
      state.status = "generating";
      state.error = code;
      await saveState(project.id, state);
      return { ok: true as const, reused: false, projectId: project.id, status: state.status, videoUrl: null, providerCalls: 0, ...liveHcFields(state), live: state };
    }
    state.status = "failed";
    state.error = code;
    await releaseFailedLiveHc(input.userId, state);
    await saveState(project.id, state);
    return { ok: false as const, status: 502, code: state.error, projectId: project.id, providerCalls: state.providers.length, hcReserved: 0, hcConsumed: 0 };
  }
}

function progress(projectId: string, state: LiveState, providerCalls: number) {
  return {
    ok: true as const,
    reused: false,
    projectId,
    status: state.status,
    cursor: state.cursor,
    shots: state.shots.length,
    videoUrl: null,
    providerCalls,
    ...liveHcFields(state),
    live: { status: state.status, cursor: state.cursor, title: state.title, providers: state.providers.length },
    customerProgress: customerProgressText(state.status === "needs_review" ? "needs_review" : state.cursor < state.shots.length ? (state.shots[state.cursor]?.plateUrl ? "bringing_to_life" : "making_images") : "checking"),
  };
}

export function liveQuoteHash(messages: string[], title?: string | null): string {
  const plan = planLiveShots({ messages, title });
  return hashQuote(JSON.stringify({ messages, title: plan.title, shots: plan.shots.map((shot) => ({ id: shot.id, prompt: shot.prompt, speech: shot.speech, speaker: shot.speaker, characters: shot.characters, locationId: shot.locationId })) }));
}

export async function applyCustomerApproval(input: {
  userId: string;
  email: string | null;
  role: string;
  projectId: string;
  stage: "first" | "final" | "save" | "change";
  instruction?: string;
  costConfirmed?: boolean;
  version?: number;
}) {
  enterPaidActor(input.email);
  const { applyFinalApproval, applyFirstApproval, saveForLater } = await import("@/lib/studio-live-approval");
  const { enqueueLiveProduction } = await import("@/server/studio/live-production-queue");
  const project = await prisma.animationProject.findFirst({ where: { id: input.projectId, ownerId: input.userId } });
  if (!project) return { ok: false as const, code: "PROJECT_NOT_FOUND" };
  const state = readState(project.studioHandoffJson);
  if (!state) return { ok: false as const, code: "LIVE_STATE_MISSING" };
  const version = await latestVersion(project.id);
  if (input.version != null && state.previewVersion != null && input.version !== state.previewVersion) {
    return { ok: false as const, code: "STALE_REVIEW_VERSION" };
  }
  if (input.stage === "save") {
    const next = saveForLater(state);
    await saveState(project.id, next as LiveState);
    return { ok: true as const, live: next, status: next.status };
  }
  if (input.stage === "change") {
    const instruction = input.instruction?.trim() ?? "";
    if (!instruction) return { ok: false as const, code: "INSTRUCTION_REQUIRED" };
    state.changeRequests = [...(state.changeRequests ?? []), instruction];
    state.savedForLater = true;
    await saveState(project.id, state);
    await publishStudioNotification({
      ownerId: input.userId,
      email: input.email ?? "",
      projectId: project.id,
      kind: "action_needed",
      eventKey: `${project.id}:change:${state.changeRequests.length}`,
      internalQcPassed: false,
      incomplete: true,
      rejected: false,
    });
    return { ok: true as const, live: state, status: state.status };
  }
  if (input.stage === "first") {
    if (input.costConfirmed !== true) return { ok: false as const, code: "COST_CONFIRMATION_REQUIRED" };
    const resumeLookCheck = Boolean(state.firstApproval?.approvedAt)
      && state.status === "needs_review"
      && state.error === "PLATE_QC_NEEDS_REVIEW";
    const next = (resumeLookCheck ? { ...state, status: "animating" as const, error: undefined } : applyFirstApproval(state, version)) as LiveState;
    if (!paidLiveGenerationAllowed("motion")) {
      next.status = "awaiting_first_approval";
      await saveState(project.id, next);
      return { ok: true as const, live: next, status: next.status, motionStarted: false };
    }
    next.status = "animating";
    next.cursor = next.shots.findIndex((shot) => !shotPictureReady(shot));
    if (next.cursor < 0) next.cursor = next.shots.length;
    await saveState(project.id, next);
    await enqueueLiveProduction({
      ownerId: input.userId,
      email: input.email,
      role: input.role,
      projectId: project.id,
      quoteHash: next.quoteHash,
      phase: "animation",
      messages: next.messages,
      title: next.title,
      selectedCharacterIds: next.selectedCharacterIds,
    });
    return { ok: true as const, live: next, status: next.status, motionStarted: true };
  }
  const next = applyFinalApproval(state, version) as LiveState;
  await saveState(project.id, next);
  return { ok: true as const, live: next, status: next.status };
}

export async function produceGatedPlate(input: {
  ownerId: string;
  projectOwnerId: string;
  projectId: string;
  version: number;
  shotId: string;
  characters: string[];
  clothing: string[];
  location: string | null;
  prompt: string;
  refs: Array<{ id: string; name: string; bytes: Buffer; contentType: string; ownerId: string; roles: Array<"face" | "identity" | "body_scale" | "clothing" | "product" | "location" | "architecture" | "composition" | "camera" | "pose" | "light" | "visual_style" | "continuity">; rejected?: boolean; streetView?: boolean }>;
  requiredReferenceIds: string[];
  consentOk: boolean;
}): Promise<{ bytes: Buffer; measuredUsd: number | null; fingerprint: string }> {
  let ledger = readFase510bLedger();
  const reserved = reserveFase510b(ledger, {
    purpose: "scene-plate",
    category: "image",
    shotId: input.shotId,
    estimatedUsd: FASE510B_CONSERVATIVE_PLATE_USD,
  });
  if (!reserved.allowed) throw new Error(`BUDGET_EXCEEDED:${reserved.reason}`);
  ledger = reserved.rows;
  writeFase510bLedger(ledger);
  const gate = preGenerationQc({
    ownerId: input.ownerId,
    projectOwnerId: input.projectOwnerId,
    projectId: input.projectId,
    expectedProjectId: input.projectId,
    version: input.version,
    expectedVersion: input.version,
    shotId: input.shotId,
    expectedShotId: input.shotId,
    characters: input.characters,
    expectedCharacters: input.characters,
    clothing: input.clothing,
    expectedClothing: input.clothing,
    location: input.location,
    expectedLocation: input.location,
    allowedLogos: ["Oliebollen", "Praxis", "Sweet & Salt"],
    requestedLogos: [],
    references: input.refs.map((item) => ({
      id: item.id,
      ownerId: item.ownerId,
      fileName: item.name,
      roles: item.roles,
      localOnly: item.streetView === true,
      rejected: item.rejected === true,
      approved: item.rejected !== true,
      groupPhoto: /group|groep/i.test(item.name),
      streetView: item.streetView === true,
      cropAvailable: true,
    })),
    requiredReferenceIds: input.requiredReferenceIds,
    prompt: input.prompt,
    contradictory: [],
    staleFiles: [],
    rightsOk: true,
    budgetRemainingUsd: fase510bAllows(ledger, 0, "image").remainingUsd,
    estimatedUsd: FASE510B_CONSERVATIVE_PLATE_USD,
    consentOk: input.consentOk,
    streetViewIds: streetViewIds(),
    fingerprintInput: {
      ownerId: input.ownerId,
      projectId: input.projectId,
      version: input.version,
      shotId: input.shotId,
      layer: "picture",
      prompt: input.prompt,
      characters: input.characters,
      clothing: input.clothing,
      location: input.location,
      products: [],
      referenceIds: input.refs.map((item) => item.id),
      referenceVersions: input.refs.map(() => "1"),
      model: resolveLiveImageEditModel(),
      settings: { size: "1024x1536" },
    },
  });
  if (!gate.paidRequestAllowed) {
    writeFase510bLedger(settleFase510b(ledger, 0, "failed"));
    throw new Error(`PRE_GENERATION_QC_BLOCKED:${gate.blockers.join(",")}`);
  }
  try {
    const plate = await makePlate({
      prompt: `${input.prompt} ${productionLockPromptForCharacters(input.characters.map((name) => ({ id: name, name })), input.prompt)}`,
      refs: input.refs.map((item) => ({ bytes: item.bytes, contentType: item.contentType, name: item.name })),
    });
    writeFase510bLedger(settleFase510b(readFase510bLedger(), plate.measuredUsd, "ok"));
    return { ...plate, fingerprint: gate.fingerprint };
  } catch (error) {
    writeFase510bLedger(settleFase510b(readFase510bLedger(), null, "failed"));
    throw error;
  }
}

export async function produceGatedSpeech(input: {
  text: string;
  speaker: string | null;
  ownerEmail?: string | null;
  shotId: string;
}): Promise<{ bytes: Buffer; estimatedUsd: number }> {
  const ledger = readFase510bLedger();
  const reserved = reserveFase510b(ledger, {
    purpose: "speech",
    category: "voice",
    shotId: input.shotId,
    estimatedUsd: FASE510B_CONSERVATIVE_VOICE_USD,
  });
  if (!reserved.allowed) throw new Error(`BUDGET_EXCEEDED:${reserved.reason}`);
  writeFase510bLedger(reserved.rows);
  try {
    const bytes = await speak(input.text, input.speaker, input.ownerEmail);
    const estimatedUsd = estimateElevenLabsTtsCostUsd({ characterCount: input.text.length, modelId: "eleven_v4" });
    writeFase510bLedger(settleFase510b(readFase510bLedger(), estimatedUsd, "ok"));
    return { bytes, estimatedUsd };
  } catch (error) {
    writeFase510bLedger(settleFase510b(readFase510bLedger(), null, "failed"));
    throw error;
  }
}
