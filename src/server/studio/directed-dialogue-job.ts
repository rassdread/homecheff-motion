/**
 * Shared speaking scene for the directed comedy.
 * Vidu lip-sync drives one face at a time on a moving video.
 * Sonic is not used.
 */

import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import type { Prisma } from "@prisma/client";
import { VideoToolsMissingError } from "@/lib/ffmpeg/ffmpeg-binary-errors";
import { requireFfmpegPath, requireFfprobePath } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import { runFfmpegCapture } from "@/lib/video-ffmpeg-capability";
import { downloadStudioMedia } from "@/lib/vercel-blob-config";
import { prisma } from "@/lib/prisma";
import { APPROVED_CHARACTER_VOICES, CHEFF_CHARACTER_ID, RASTA_CHARACTER_ID } from "@/lib/studio-approved-character-voices";
import { directedDialoguePreview } from "@/lib/studio-directed-comedy";
import { PROOF_COMPACT_CUT, proofCompactTiming } from "@/lib/studio-proof-compact";
import { requestWorkerDialogueFaceFrames, requestWorkerSpeakerFace } from "@/lib/video-worker-client";
import { COMEDY_STILL_HC, COMEDY_STILL_PROVIDER_USD } from "@/lib/studio-comedy-sources";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";
import { renderComedyDialoguePlate, renderRestoredDialoguePlate } from "@/server/studio/comedy-plate-sources";
import { withStudioCreditGate } from "@/server/studio-account/with-studio-credit-gate";
import { generateElevenLabsSfx } from "@/lib/elevenlabs-music-sfx";
import { persistQuotaCheckedBlob } from "@/server/studio-account/studio-storage-enforcement";
import { mp4VideoGeometry, punchlineContainersMatch } from "@/server/lipsync/container-probe";
import { faceBoxFromRgba, faceTrackInside, shiftFaceTrack, speakerSearch, type FaceBox } from "@/server/lipsync/face-box";
import { CHEFF_ISOLATE_SHA256, CHEFF_ISOLATE_TRACK } from "@/server/lipsync/fixtures/cheff-isolate-track";
import {
  SYNC3_MODEL,
  SYNC3_PUNCHLINE_SELECTION,
  createSync3BoxGeneration,
  createSync3Generation,
  freeGenerationsRemaining,
  listSyncGenerationCount,
  listSyncModels,
  readSyncAccount,
  readSyncGeneration,
  syncApiKeyPresent,
  type SyncAccountView,
} from "@/server/lipsync/providers/sync-labs";
import {
  assertViduApiKeyPresent,
  assertViduRealCallsEnabled,
  viduBaseUrl,
} from "@/server/video-providers/vidu-config";
import { COST_ACTION, COST_UNIT, UNIT_COST_USD } from "@/server/provider-cost/cost-event-types";
import type { SessionUser } from "@/server/auth/session";

const MOTION_HC = STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo;
const LIPSYNC_HC = STUDIO_NL_HC_ACTION_TARGETS.lipsync_talking_avatar;
const SFX_HC = STUDIO_NL_HC_ACTION_TARGETS.sfx_generation;

const SPEAKERS = {
  rasta: { lineId: "rasta-grown", modelId: "eleven_v4", characterId: RASTA_CHARACTER_ID },
  cheff: { lineId: "cheff-punchline", modelId: "eleven_v3", characterId: CHEFF_CHARACTER_ID },
} as const;

type SpeakerId = keyof typeof SPEAKERS;

export type SpeakerFaceLink = {
  characterId: string;
  speaker: "cheff";
  voiceId: string;
  interval: { startSeconds: number; endSeconds: number };
  width: number;
  height: number;
  frames: number;
  boxes: FaceBox[];
  source: "proposed" | "corrected";
  videoKind: "isolate";
};

const CHEFF_FACE_WIDTH = 362;
const CHEFF_FACE_HEIGHT = 520;
const CHEFF_FACE_FRAMES = 57;

const MOTION_PROMPT =
  "The same two characters stay together in the garden and both faces stay large and toward the camera. Rasta looks at CHEFF, lifts the cannabis flower tops in his hand, and moves his mouth as if asking a short question. CHEFF watches him and does not speak yet. Then CHEFF looks at Rasta, raises his eyebrows, and makes one short warning wag with his open hand while Rasta listens and reacts. Legs and arms move. No camera zoom. No text. Keep both faces, clothing, and the garden.";

const PROOF_MOTION_PROMPT =
  "Both characters stay together in the same sunny garden. Keep their faces, skin, hair, clothes and accessories exactly as in the image. Rasta keeps his long dreadlocks, olive short-sleeve button shirt over a white shirt, navy trousers and white sneakers. He does not wear a chef hat, a mini chef hat, or a chef-hat pin. He holds cut cannabis flower tops, not a flower pot and not vegetables. CHEFF keeps his pale face, white chef toque, green apron, green tie, navy trousers, black shoes and white gloves. First Rasta looks at CHEFF, lifts the tops a little and moves his mouth as if asking one short question, while CHEFF listens. Then a short pause. Then CHEFF raises his eyebrows and one open warning hand and moves his mouth as if giving a short warning, while Rasta listens and reacts with his eyes and shoulders. During that warning CHEFF's face stays large and toward the camera, both eyes visible, with only a slight turn toward Rasta and never a side profile. Heads, hands and bodies move. No camera zoom, no fade, no pan, no text.";

export type DirectedSpeakerPass = {
  taskId?: string;
  credits?: number | null;
  url?: string;
  hc?: number | null;
  error?: string;
  refSource?: "video-frame";
};

export type DirectedDialogueJob = {
  status: "plate" | "motion_running" | "motion_ready" | "lipsync_running" | "speaking_ready" | "failed";
  plateUrl?: string;
  plateModel?: string;
  plateHc?: number;
  motionTaskId?: string;
  motionUrl?: string;
  motionCredits?: number | null;
  motionHc?: number | null;
  slices?: Partial<Record<SpeakerId, string>>;
  passes?: Partial<Record<SpeakerId, DirectedSpeakerPass>>;
  sfx?: Partial<Record<"rustle" | "garden", { url: string; hc: number }>>;
  playbackUrl?: string;
  restoredPlateUrl?: string;
  restoredPlateModel?: string;
  restoredPlateHc?: number | null;
  rejectedPlateUrl?: string;
  repairRequests?: number;
  repairRequestsCharged?: number;
  repairHc?: number | null;
  proofMotionTaskId?: string;
  proofMotionUrl?: string;
  proofMotionCredits?: number | null;
  proofMotionHc?: number | null;
  proofSlices?: Partial<Record<SpeakerId, string>>;
  proofPasses?: Partial<Record<SpeakerId, DirectedSpeakerPass>>;
  proofFace?: Partial<Record<SpeakerId, string>>;
  proofFaceHandoff?: Partial<Record<SpeakerId, string>>;
  proofFaceHandoffBy?: "video-worker";
  proofPlaybackUrl?: string;
  proofCompactUrl?: string;
  proofCompactPauseSeconds?: number;
  proofCompactDurationSeconds?: number;
  proofVerdict?: "rejected";
  proofVerdictReason?: string;
  proofCheffIsolateUrl?: string;
  proofCheffIsolateRefUrl?: string;
  proofCheffIsolateTaskId?: string;
  proofCheffIsolateCredits?: number | null;
  proofCheffIsolateHc?: number | null;
  proofCheffIsolateError?: string;
  proofCheffLipsyncUrl?: string;
  proofCheffRestoreUrl?: string;
  proofCheffMouthUrl?: string;
  proofCheffMouthHc?: number | null;
  proofCheffCompareUrl?: string;
  proofSync3TaskId?: string;
  proofSync3Url?: string;
  proofSync3SourceUrl?: string;
  proofSync3FrameUrl?: string;
  proofSync3Status?: string;
  proofSync3Error?: string;
  proofSync3Hc?: 0;
  proofSync3ProviderUsd?: 0;
  proofSync3GenerationsBefore?: number | null;
  proofSync3GenerationsAfter?: number | null;
  speakerFace?: SpeakerFaceLink;
  proofSync3BoxTaskId?: string;
  proofSync3BoxUrl?: string;
  proofSync3BoxControlUrl?: string;
  proofSync3BoxStatus?: string;
  proofSync3BoxError?: string;
  proofSync3BoxHc?: 0;
  proofSync3BoxProviderUsd?: 0;
  proofSync3BoxAttempted?: boolean;
  proofSync3BoxCreateSaved?: boolean;
  proofSync3BoxCreateHttp?: number | null;
  proofSync3BoxWarnings?: string[];
  proofSync3BoxErrorCode?: string | null;
  proofSync3BoxProviderError?: string | null;
  proofSync3BoxOutputDuration?: number | null;
  proofSync3BoxMouthVerified?: false;
  proofSync3MouthCompareUrl?: string;
  proofSync3Account?: SyncAccountView;
  proofSync3AccountAfter?: SyncAccountView;
  pronunciationUrl?: string;
  pronunciationRequest?: string;
  pronunciationHc?: number | null;
  pronunciationSeconds?: number | null;
  error?: string;
  createdAt: string;
};

type Handoff = {
  directedDialogue?: DirectedDialogueJob;
  generativeComedy?: { plates?: { garden?: string } };
  performanceTrials?: Record<string, { audioUrl?: string }>;
};

function passPublic(pass: DirectedSpeakerPass | undefined) {
  return {
    started: Boolean(pass?.taskId),
    ready: Boolean(pass?.url),
    hc: pass?.hc ?? null,
    credits: pass?.credits ?? null,
    error: pass?.error ?? null,
    refSource: pass?.refSource ?? null,
  };
}

function publicJob(job: DirectedDialogueJob) {
  return {
    status: job.status,
    plateReady: Boolean(job.plateUrl),
    motionReady: Boolean(job.motionUrl),
    plateHc: job.plateHc ?? null,
    motionHc: job.motionHc ?? null,
    motionTaskId: job.motionTaskId ?? null,
    motionCredits: job.motionCredits ?? null,
    slicesReady: { rasta: Boolean(job.slices?.rasta), cheff: Boolean(job.slices?.cheff) },
    passes: {
      rasta: passPublic(job.passes?.rasta),
      cheff: passPublic(job.passes?.cheff),
    },
    sfxReady: { rustle: Boolean(job.sfx?.rustle?.url), garden: Boolean(job.sfx?.garden?.url) },
    playbackReady: Boolean(job.playbackUrl),
    restoredPlateReady: Boolean(job.restoredPlateUrl),
    restoredPlateHc: job.restoredPlateHc ?? null,
    repairRequests: job.repairRequests ?? null,
    repairHc: job.repairHc ?? null,
    pronunciationReady: Boolean(job.pronunciationUrl),
    pronunciationRequest: job.pronunciationRequest ?? null,
    pronunciationHc: job.pronunciationHc ?? null,
    pronunciationSeconds: job.pronunciationSeconds ?? null,
    proofMotionReady: Boolean(job.proofMotionUrl),
    proofMotionHc: job.proofMotionHc ?? null,
    proofMotionCredits: job.proofMotionCredits ?? null,
    proofSlicesReady: { rasta: Boolean(job.proofSlices?.rasta), cheff: Boolean(job.proofSlices?.cheff) },
    proofFaceReady: { rasta: Boolean(job.proofFace?.rasta), cheff: Boolean(job.proofFace?.cheff) },
    proofFaceHandoffReady: { rasta: Boolean(job.proofFaceHandoff?.rasta), cheff: Boolean(job.proofFaceHandoff?.cheff) },
    proofFaceHandoffBy: job.proofFaceHandoffBy ?? null,
    proofPasses: {
      rasta: passPublic(job.proofPasses?.rasta),
      cheff: passPublic(job.proofPasses?.cheff),
    },
    proofPlaybackReady: Boolean(job.proofPlaybackUrl),
    proofCompactReady: Boolean(job.proofCompactUrl),
    proofCompactPauseSeconds: job.proofCompactPauseSeconds ?? null,
    proofCompactDurationSeconds: job.proofCompactDurationSeconds ?? null,
    proofVerdict: job.proofVerdict ?? null,
    proofVerdictReason: job.proofVerdictReason ?? null,
    proofCheffIsolateReady: Boolean(job.proofCheffIsolateUrl),
    proofCheffLipsyncReady: Boolean(job.proofCheffLipsyncUrl),
    proofCheffRestoreReady: Boolean(job.proofCheffRestoreUrl),
    proofCheffMouthReady: Boolean(job.proofCheffMouthUrl),
    proofCheffMouthHc: job.proofCheffMouthHc ?? null,
    proofCheffCompareReady: Boolean(job.proofCheffCompareUrl),
    proofViduCheffReady: Boolean(job.proofPasses?.cheff?.url),
    proofSync3Ready: Boolean(job.proofSync3Url),
    proofSync3SourceReady: Boolean(job.proofSync3SourceUrl),
    proofSync3FrameReady: Boolean(job.proofSync3FrameUrl),
    proofSync3Status: job.proofSync3Status ?? null,
    proofSync3Error: job.proofSync3Error ?? null,
    proofSync3Hc: job.proofSync3Hc ?? null,
    proofSync3ProviderUsd: job.proofSync3ProviderUsd ?? null,
    proofSync3GenerationsBefore: job.proofSync3GenerationsBefore ?? null,
    proofSync3GenerationsAfter: job.proofSync3GenerationsAfter ?? null,
    speakerFaceReady: Boolean(job.speakerFace && job.speakerFace.boxes.length > 0),
    speakerFaceSource: job.speakerFace?.source ?? null,
    speakerFaceWidth: job.speakerFace?.width ?? null,
    speakerFaceHeight: job.speakerFace?.height ?? null,
    proofSync3BoxReady: Boolean(job.proofSync3BoxUrl),
    proofSync3BoxControlReady: Boolean(job.proofSync3BoxControlUrl),
    proofSync3BoxStatus: job.proofSync3BoxStatus ?? null,
    proofSync3BoxError: job.proofSync3BoxError ?? null,
    proofSync3BoxHc: job.proofSync3BoxHc ?? null,
    proofSync3BoxProviderUsd: job.proofSync3BoxProviderUsd ?? null,
    proofSync3BoxCreateSaved: job.proofSync3BoxCreateSaved === true,
    proofSync3BoxWarnings: job.proofSync3BoxWarnings ?? null,
    proofSync3BoxErrorCode: job.proofSync3BoxErrorCode ?? null,
    proofSync3BoxProviderError: job.proofSync3BoxProviderError ?? null,
    proofSync3BoxOutputDuration: job.proofSync3BoxOutputDuration ?? null,
    proofSync3BoxMouthVerified: false,
    proofSync3MouthCompareReady: Boolean(job.proofSync3MouthCompareUrl),
    proofSync3Account: job.proofSync3Account ?? null,
    proofSync3AccountAfter: job.proofSync3AccountAfter ?? null,
    proofCheffIsolateHc: job.proofCheffIsolateHc ?? null,
    proofCheffIsolateCredits: job.proofCheffIsolateCredits ?? null,
    proofCheffIsolateError: job.proofCheffIsolateError ?? null,
    error: job.error ?? null,
    preview: directedDialoguePreview(),
  };
}

async function readOwned(userId: string, projectId: string): Promise<Handoff | null> {
  const project = await prisma.animationProject.findFirst({
    where: { id: projectId, ownerId: userId },
    select: { studioHandoffJson: true },
  });
  if (!project) return null;
  const handoff = project.studioHandoffJson;
  if (!handoff || typeof handoff !== "object" || Array.isArray(handoff)) return {};
  return handoff as Handoff;
}

async function saveJob(projectId: string, job: DirectedDialogueJob): Promise<void> {
  const project = await prisma.animationProject.findUnique({
    where: { id: projectId },
    select: { studioHandoffJson: true },
  });
  const current = (project?.studioHandoffJson && typeof project.studioHandoffJson === "object" && !Array.isArray(project.studioHandoffJson)
    ? project.studioHandoffJson
    : {}) as Handoff;
  await prisma.animationProject.update({
    where: { id: projectId },
    data: { studioHandoffJson: { ...current, directedDialogue: job } as Prisma.InputJsonValue },
  });
}

async function viduJson(method: string, path: string, body?: unknown) {
  assertViduRealCallsEnabled();
  assertViduApiKeyPresent();
  const res = await fetch(`${viduBaseUrl()}${path}`, {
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

function viduState(json: Record<string, unknown>): string {
  return typeof json.state === "string" ? json.state.toLowerCase() : "";
}

function creationUrl(json: Record<string, unknown>): string | null {
  const creations = json.creations;
  if (!Array.isArray(creations) || !creations[0] || typeof creations[0] !== "object") return null;
  const url = (creations[0] as { url?: string }).url;
  return typeof url === "string" && url.startsWith("http") ? url : null;
}

export async function readDirectedDialogue(input: { userId: string; projectId: string }) {
  const handoff = await readOwned(input.userId, input.projectId);
  if (!handoff) return null;
  return publicJob(handoff.directedDialogue ?? {
    status: "plate",
    createdAt: new Date().toISOString(),
  });
}

export async function directedMediaUrl(input: {
  userId: string;
  projectId: string;
  kind: string;
}): Promise<string | null> {
  const handoff = await readOwned(input.userId, input.projectId);
  const job = handoff?.directedDialogue;
  if (!job) return null;
  if (input.kind === "plate") return job.plateUrl ?? null;
  if (input.kind === "motion") return job.motionUrl ?? null;
  if (input.kind === "slice-rasta") return job.slices?.rasta ?? null;
  if (input.kind === "slice-cheff") return job.slices?.cheff ?? null;
  if (input.kind === "lipsync-rasta") return job.passes?.rasta?.url ?? null;
  if (input.kind === "lipsync-cheff") return job.passes?.cheff?.url ?? null;
  if (input.kind === "sfx-rustle") return job.sfx?.rustle?.url ?? null;
  if (input.kind === "sfx-garden") return job.sfx?.garden?.url ?? null;
  if (input.kind === "play") return job.playbackUrl ?? null;
  if (input.kind === "restored-plate") return job.restoredPlateUrl ?? null;
  if (input.kind === "pronunciation") return job.pronunciationUrl ?? null;
  if (input.kind === "proof-motion") return job.proofMotionUrl ?? null;
  if (input.kind === "proof-play") return job.proofPlaybackUrl ?? null;
  if (input.kind === "proof-compact") return job.proofCompactUrl ?? null;
  if (input.kind === "proof-cheff-isolate") return job.proofCheffIsolateUrl ?? null;
  if (input.kind === "proof-cheff-lipsync") return job.proofCheffLipsyncUrl ?? null;
  if (input.kind === "proof-cheff-restore") return job.proofCheffRestoreUrl ?? null;
  if (input.kind === "proof-cheff-mouth") return job.proofCheffMouthUrl ?? null;
  if (input.kind === "proof-cheff-compare") return job.proofCheffCompareUrl ?? null;
  if (input.kind === "proof-vidu-cheff") return job.proofPasses?.cheff?.url ?? null;
  if (input.kind === "proof-slice-cheff") return job.proofSlices?.cheff ?? null;
  if (input.kind === "proof-sync3") return job.proofSync3Url ?? null;
  if (input.kind === "proof-sync3-source") return job.proofSync3SourceUrl ?? null;
  if (input.kind === "proof-sync3-frame") return job.proofSync3FrameUrl ?? null;
  if (input.kind === "proof-sync3-boxes") return job.proofSync3BoxControlUrl ?? null;
  if (input.kind === "proof-sync3-box") return job.proofSync3BoxUrl ?? null;
  if (input.kind === "proof-sync3-mouth") return job.proofSync3MouthCompareUrl ?? null;
  if (input.kind === "ref-rasta" || input.kind === "ref-cheff") {
    const characterId = input.kind === "ref-cheff" ? CHEFF_CHARACTER_ID : RASTA_CHARACTER_ID;
    return referenceUrl(input.userId, characterId);
  }
  return null;
}

export async function startDialoguePlate(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  if (!handoff) return { ok: false as const, status: 404, code: "PROJECT_NOT_FOUND" };
  if (handoff.directedDialogue?.plateUrl) {
    return { ok: true as const, already: true, job: publicJob(handoff.directedDialogue) };
  }
  const gated = await withStudioCreditGate({
    user: input.user,
    actionType: "image_generation",
    projectId: input.projectId,
    confirmed: true,
    overrideCredits: COMEDY_STILL_HC,
    storage: { kind: "none" },
    execute: () => renderComedyDialoguePlate({
      ownerId: input.user.id,
      projectId: input.projectId,
      continuityUrl: handoff.generativeComedy?.plates?.garden,
    }),
    isFailure: (result) => !result.ok,
    buildCostEvent: (result) => ({
      provider: "openai",
      costActionType: COST_ACTION.OPENAI_SCENE_IMAGE,
      unitType: COST_UNIT.REQUEST,
      unitsUsed: 1,
      unitCostUsd: COMEDY_STILL_PROVIDER_USD,
      userId: input.user.id,
      projectId: input.projectId,
      status: result.ok ? "completed" : "failed",
      isEstimated: true,
      estimateReason: "registry_0.04_usd_invoice_missing",
      metadataJson: { invoicedUsd: null, test: "comedy_dialogue_plate", model: result.ok ? result.model : null },
    }),
  });
  if ("blocked" in gated) return { ok: false as const, status: gated.blocked.status, code: "PLATE_CHARGE_BLOCKED" };
  if (!gated.result.ok) return { ok: false as const, status: 502, code: gated.result.code };
  const job: DirectedDialogueJob = {
    status: "plate",
    plateUrl: gated.result.url,
    plateModel: gated.result.model,
    plateHc: gated.estimatedCredits ?? COMEDY_STILL_HC,
    createdAt: new Date().toISOString(),
  };
  await saveJob(input.projectId, job);
  return { ok: true as const, already: false, job: publicJob(job) };
}

export async function startRestoredDialoguePlate(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const existing = handoff?.directedDialogue;
  if (!handoff || !existing) return { ok: false as const, status: 404, code: "PROJECT_NOT_FOUND" };
  if (existing.restoredPlateUrl) return { ok: true as const, already: true, job: publicJob(existing) };
  const gated = await withStudioCreditGate({
    user: input.user,
    actionType: "image_generation",
    projectId: input.projectId,
    confirmed: true,
    overrideCredits: COMEDY_STILL_HC,
    storage: { kind: "none" },
    execute: () => renderRestoredDialoguePlate({
      ownerId: input.user.id,
      projectId: input.projectId,
      blockedUrls: [existing.plateUrl, existing.motionUrl, existing.playbackUrl].filter((url): url is string => Boolean(url)),
    }),
    isFailure: (result) => !result.ok,
    buildCostEvent: (result) => ({
      provider: "openai",
      costActionType: COST_ACTION.OPENAI_SCENE_IMAGE,
      unitType: COST_UNIT.REQUEST,
      unitsUsed: 1,
      unitCostUsd: COMEDY_STILL_PROVIDER_USD,
      userId: input.user.id,
      projectId: input.projectId,
      status: result.ok ? "completed" : "failed",
      isEstimated: true,
      estimateReason: "registry_0.04_usd_invoice_missing",
      metadataJson: { invoicedUsd: null, test: "comedy_dialogue_plate_restored", model: result.ok ? result.model : null },
    }),
  });
  if ("blocked" in gated) return { ok: false as const, status: gated.blocked.status, code: "PLATE_CHARGE_BLOCKED" };
  if (!gated.result.ok) return { ok: false as const, status: 502, code: gated.result.code };
  const next: DirectedDialogueJob = {
    ...existing,
    restoredPlateUrl: gated.result.url,
    restoredPlateModel: gated.result.model,
    restoredPlateHc: gated.estimatedCredits ?? COMEDY_STILL_HC,
  };
  await saveJob(input.projectId, next);
  return { ok: true as const, already: false, job: publicJob(next) };
}

const REPAIR_REQUESTS = 3;

/** Record the masked edits that already ran. Does not call the image provider again. */
export async function recordDialogueRepairCharge(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const existing = handoff?.directedDialogue;
  if (!handoff || !existing?.restoredPlateUrl) return { ok: false as const, status: 404, code: "PROJECT_NOT_FOUND" };
  let job = existing;
  let charged = job.repairRequestsCharged ?? 0;
  if (charged >= REPAIR_REQUESTS) return { ok: true as const, already: true, job: publicJob(job) };
  let hc = job.repairHc ?? 0;
  while (charged < REPAIR_REQUESTS) {
    const attempt = charged + 1;
    const gated = await withStudioCreditGate({
      user: input.user,
      actionType: "image_generation",
      projectId: input.projectId,
      confirmed: true,
      overrideCredits: COMEDY_STILL_HC,
      storage: { kind: "none" },
      execute: async () => ({ ok: true as const }),
      isFailure: () => false,
      buildCostEvent: () => ({
        provider: "openai",
        costActionType: COST_ACTION.OPENAI_SCENE_IMAGE,
        unitType: COST_UNIT.REQUEST,
        unitsUsed: 1,
        unitCostUsd: COMEDY_STILL_PROVIDER_USD,
        userId: input.user.id,
        projectId: input.projectId,
        status: "completed",
        isEstimated: true,
        estimateReason: "registry_0.04_usd_invoice_missing",
        metadataJson: {
          invoicedUsd: null,
          test: "comedy_dialogue_plate_repair",
          model: "gpt-image-2.5-sunburst",
          alreadyGenerated: true,
          attempt,
        },
      }),
    });
    if ("blocked" in gated) return { ok: false as const, status: gated.blocked.status, code: "REPAIR_CHARGE_BLOCKED", job: publicJob(job) };
    hc += gated.estimatedCredits ?? COMEDY_STILL_HC;
    charged += 1;
    job = { ...job, repairRequests: REPAIR_REQUESTS, repairRequestsCharged: charged, repairHc: hc };
    await saveJob(input.projectId, job);
  }
  return { ok: true as const, already: false, job: publicJob(job) };
}

export async function startDialogueMotion(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.plateUrl) return { ok: false as const, status: 409, code: "PLATE_REQUIRED" };
  if (job.motionTaskId || job.motionUrl) return { ok: true as const, already: true, job: publicJob(job) };
  const started = await viduJson("POST", "/ent/v2/img2video", {
    model: "viduq4-preview",
    images: [job.plateUrl],
    prompt: MOTION_PROMPT,
    is_rec: false,
    duration: 8,
    resolution: "720p",
    audio: false,
  });
  if (!started.ok || typeof started.json.task_id !== "string") {
    const failed: DirectedDialogueJob = { ...job, status: "failed", error: `VIDU_MOTION_${started.status}` };
    await saveJob(input.projectId, failed);
    return { ok: false as const, status: 502, code: failed.error };
  }
  const next: DirectedDialogueJob = {
    ...job,
    status: "motion_running",
    motionTaskId: started.json.task_id,
    motionCredits: typeof started.json.credits === "number" ? started.json.credits : null,
  };
  await saveJob(input.projectId, next);
  return { ok: true as const, already: false, job: publicJob(next) };
}

export async function advanceDialogueMotion(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.motionTaskId) return { ok: false as const, status: 404, code: "MOTION_NOT_STARTED" };
  if (job.motionUrl) return { ok: true as const, job: publicJob(job) };
  const polled = await viduJson("GET", `/ent/v2/tasks/${encodeURIComponent(job.motionTaskId)}/creations`);
  const state = viduState(polled.json);
  const credits = typeof polled.json.credits === "number" ? polled.json.credits : job.motionCredits ?? null;
  if (state === "failed" || state === "error") {
    const failed: DirectedDialogueJob = { ...job, status: "failed", motionCredits: credits, error: "VIDU_MOTION_FAILED" };
    await saveJob(input.projectId, failed);
    return { ok: true as const, job: publicJob(failed) };
  }
  const url = creationUrl(polled.json);
  if (state !== "success" || !url) {
    const running: DirectedDialogueJob = { ...job, status: "motion_running", motionCredits: credits };
    await saveJob(input.projectId, running);
    return { ok: true as const, job: publicJob(running) };
  }
  const video = await downloadStudioMedia(url);
  const body = Buffer.from(await video.arrayBuffer());
  const stored = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-dialogue-motion.mp4`,
    body,
    contentType: "video/mp4",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-dialogue-motion", provider: "vidu" },
  });
  const gated = await withStudioCreditGate({
    user: input.user,
    actionType: "motion_render",
    projectId: input.projectId,
    confirmed: true,
    overrideCredits: MOTION_HC,
    relatedJobId: job.motionTaskId,
    storage: { kind: "none" },
    execute: async () => ({ ok: true }),
    buildCostEvent: () => ({
      provider: "vidu",
      costActionType: COST_ACTION.VIDU_RENDER,
      unitType: credits != null ? COST_UNIT.CREDITS : COST_UNIT.REQUEST,
      unitsUsed: credits ?? 1,
      unitCostUsd: UNIT_COST_USD.vidu_credit,
      userId: input.user.id,
      projectId: input.projectId,
      relatedJobId: job.motionTaskId,
      isEstimated: true,
      estimateReason: credits != null ? "provider_reported_credits_invoice_missing" : "invoice_missing",
      metadataJson: { invoicedUsd: null, test: "comedy_dialogue_motion", measuredCredits: credits },
    }),
  });
  const ready: DirectedDialogueJob = {
    ...job,
    status: "motion_ready",
    motionUrl: stored.url,
    motionCredits: credits,
    motionHc: "blocked" in gated ? null : gated.estimatedCredits ?? MOTION_HC,
    error: "blocked" in gated ? "MOTION_CHARGE_FAILED" : undefined,
  };
  await saveJob(input.projectId, ready);
  return { ok: true as const, job: publicJob(ready) };
}

export async function startProofMotion(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.restoredPlateUrl) return { ok: false as const, status: 409, code: "RESTORED_PLATE_REQUIRED" };
  if (job.proofMotionTaskId || job.proofMotionUrl) return { ok: true as const, already: true, job: publicJob(job) };
  const started = await viduJson("POST", "/ent/v2/img2video", {
    model: "viduq4-preview",
    images: [job.restoredPlateUrl],
    prompt: PROOF_MOTION_PROMPT,
    is_rec: false,
    duration: 8,
    resolution: "720p",
    audio: false,
  });
  if (!started.ok || typeof started.json.task_id !== "string") {
    const failed: DirectedDialogueJob = { ...job, error: `VIDU_PROOF_MOTION_${started.status}` };
    await saveJob(input.projectId, failed);
    return { ok: false as const, status: 502, code: failed.error };
  }
  const next: DirectedDialogueJob = {
    ...job,
    proofMotionTaskId: started.json.task_id,
    proofMotionCredits: typeof started.json.credits === "number" ? started.json.credits : null,
    error: undefined,
  };
  await saveJob(input.projectId, next);
  return { ok: true as const, already: false, job: publicJob(next) };
}

export async function advanceProofMotion(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.proofMotionTaskId) return { ok: false as const, status: 404, code: "PROOF_MOTION_NOT_STARTED" };
  if (job.proofMotionUrl) return { ok: true as const, job: publicJob(job) };
  const polled = await viduJson("GET", `/ent/v2/tasks/${encodeURIComponent(job.proofMotionTaskId)}/creations`);
  const state = viduState(polled.json);
  const credits = typeof polled.json.credits === "number" ? polled.json.credits : job.proofMotionCredits ?? null;
  if (state === "failed" || state === "error") {
    const failed: DirectedDialogueJob = { ...job, proofMotionCredits: credits, error: "VIDU_PROOF_MOTION_FAILED" };
    await saveJob(input.projectId, failed);
    return { ok: true as const, job: publicJob(failed) };
  }
  const url = creationUrl(polled.json);
  if (state !== "success" || !url) {
    const running: DirectedDialogueJob = { ...job, proofMotionCredits: credits };
    await saveJob(input.projectId, running);
    return { ok: true as const, job: publicJob(running) };
  }
  const video = await downloadStudioMedia(url);
  const body = Buffer.from(await video.arrayBuffer());
  const stored = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-dialogue-proof-motion.mp4`,
    body,
    contentType: "video/mp4",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-dialogue-proof-motion", provider: "vidu" },
  });
  const gated = await withStudioCreditGate({
    user: input.user,
    actionType: "motion_render",
    projectId: input.projectId,
    confirmed: true,
    overrideCredits: MOTION_HC,
    relatedJobId: job.proofMotionTaskId,
    storage: { kind: "none" },
    execute: async () => ({ ok: true }),
    buildCostEvent: () => ({
      provider: "vidu",
      costActionType: COST_ACTION.VIDU_RENDER,
      unitType: credits != null ? COST_UNIT.CREDITS : COST_UNIT.REQUEST,
      unitsUsed: credits ?? 1,
      unitCostUsd: UNIT_COST_USD.vidu_credit,
      userId: input.user.id,
      projectId: input.projectId,
      relatedJobId: job.proofMotionTaskId,
      isEstimated: true,
      estimateReason: credits != null ? "provider_reported_credits_invoice_missing" : "invoice_missing",
      metadataJson: { invoicedUsd: null, test: "comedy_dialogue_proof_motion", measuredCredits: credits },
    }),
  });
  const ready: DirectedDialogueJob = {
    ...job,
    proofMotionUrl: stored.url,
    proofMotionCredits: credits,
    proofMotionHc: "blocked" in gated ? null : gated.estimatedCredits ?? MOTION_HC,
    error: "blocked" in gated ? "PROOF_MOTION_CHARGE_FAILED" : undefined,
  };
  await saveJob(input.projectId, ready);
  return { ok: true as const, job: publicJob(ready) };
}

function isSpeaker(value: string): value is SpeakerId {
  return value === "rasta" || value === "cheff";
}

export async function storeDialogueSlice(input: {
  user: SessionUser;
  projectId: string;
  speaker: string;
  body: Buffer;
}) {
  if (!isSpeaker(input.speaker) || input.body.length < 1000) {
    return { ok: false as const, status: 400, code: "SLICE_REQUIRED" };
  }
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.motionUrl) return { ok: false as const, status: 409, code: "MOTION_REQUIRED" };
  const stored = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-dialogue-slice-${input.speaker}.mp4`,
    body: input.body,
    contentType: "video/mp4",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: `trial-dialogue-slice-${input.speaker}`, provider: "vidu" },
  });
  const previous = job.passes?.[input.speaker];
  const passes = previous?.error && !previous.url
    ? { ...job.passes, [input.speaker]: {} }
    : job.passes;
  const next: DirectedDialogueJob = {
    ...job,
    status: job.status === "failed" ? "motion_ready" : job.status,
    slices: { ...job.slices, [input.speaker]: stored.url },
    passes,
    error: previous?.error && !previous.url ? undefined : job.error,
  };
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

async function faceStill(
  ownerId: string,
  projectId: string,
  speaker: SpeakerId,
  sliceUrl: string | undefined,
  slot: "trial" | "proof" | "handoff",
): Promise<{ url: string; width: number; height: number } | null> {
  if (!sliceUrl) return null;
  const dir = await mkdtemp(path.join(tmpdir(), "hc-face-"));
  try {
    const response = await downloadStudioMedia(sliceUrl);
    if (!response.ok) return null;
    const source = Buffer.from(await response.arrayBuffer());
    const videoPath = path.join(dir, "slice.mp4");
    const framePath = path.join(dir, "frame.png");
    await writeFile(videoPath, source);
    const ffmpeg = await requireFfmpegPath();
    const grabbed = await runFfmpegCapture(
      ffmpeg,
      ["-y", "-i", videoPath, "-ss", "0.150", "-frames:v", "1", "-f", "image2", framePath],
      { timeoutMs: 60_000 },
    );
    if (grabbed.code !== 0) return null;
    const frame = await readFile(framePath);
    const meta = await sharp(frame).metadata();
    if (meta.format !== "png") return null;
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    if (width < 200 || height < 200) return null;
    const left = speaker === "cheff" ? Math.round(width * 0.5) : Math.round(width * 0.06);
    const top = Math.round(height * 0.02);
    const cropWidth = Math.min(width - left, Math.round(width * 0.42));
    const cropHeight = Math.min(height - top, Math.round(height * 0.36));
    const png = await sharp(frame).extract({ left, top, width: cropWidth, height: cropHeight }).png().toBuffer();
    const cropped = await sharp(png).metadata();
    if (cropped.format !== "png" || !cropped.width || !cropped.height) return null;
    const stored = await persistQuotaCheckedBlob(ownerId, {
      pathname: `studio/${ownerId}/comedy/${projectId}/${slot}-dialogue-face-${speaker}.png`,
      body: png,
      contentType: "image/png",
      allowOverwrite: true,
      context: { projectId, uploadTarget: `${slot}-dialogue-face-${speaker}`, provider: "ffmpeg" },
    });
    return { url: stored.url, width: cropped.width, height: cropped.height };
  } catch {
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function referenceUrl(userId: string, characterId: string): Promise<string | null> {
  const character = await prisma.studioCharacter.findFirst({
    where: { id: characterId, ownerId: userId },
    select: { referenceImageUrl: true },
  });
  const url = character?.referenceImageUrl;
  return typeof url === "string" && url.startsWith("http") ? url : null;
}

export async function startDialogueLipsync(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.motionUrl) return { ok: false as const, status: 409, code: "MOTION_REQUIRED" };
  const next: DirectedDialogueJob = { ...job, passes: { ...job.passes }, status: "lipsync_running" };
  let missing = "";
  for (const speaker of ["rasta", "cheff"] as const) {
    const existing = next.passes?.[speaker];
    if (existing?.url || (existing?.taskId && !existing?.error)) continue;
    const slice = next.slices?.[speaker];
    const audio = handoff.performanceTrials?.[`${SPEAKERS[speaker].lineId}-${SPEAKERS[speaker].modelId}`]?.audioUrl;
    const frame = await faceStill(input.user.id, input.projectId, speaker, slice, "trial");
    const ref = frame?.url;
    if (!slice || !audio || !ref) {
      missing = !slice ? "SLICE_REQUIRED" : !audio ? "TRIAL_AUDIO_REQUIRED" : "FACE_FRAME_REQUIRED";
      continue;
    }
    const started = await viduJson("POST", "/ent/v2/lip-sync", {
      video_url: slice,
      audio_url: audio,
      ref_photo_url: ref,
    });
    if (!started.ok || typeof started.json.task_id !== "string") {
      next.status = "failed";
      next.error = `VIDU_LIPSYNC_${speaker}_${started.status}`;
      next.passes = { ...next.passes, [speaker]: { error: next.error, credits: typeof started.json.credits === "number" ? started.json.credits : null } };
      await saveJob(input.projectId, next);
      return { ok: false as const, status: 502, code: next.error };
    }
    next.passes = {
      ...next.passes,
      [speaker]: {
        taskId: started.json.task_id,
        credits: typeof started.json.credits === "number" ? started.json.credits : null,
        refSource: "video-frame",
      },
    };
    await saveJob(input.projectId, next);
  }
  if (!next.passes?.rasta?.taskId && !next.passes?.cheff?.taskId) {
    return { ok: false as const, status: 409, code: missing || "SLICE_REQUIRED" };
  }
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

export async function advanceDialogueLipsync(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.passes?.rasta?.taskId && !job?.passes?.cheff?.taskId) {
    return { ok: false as const, status: 404, code: "LIPSYNC_NOT_STARTED" };
  }
  const next: DirectedDialogueJob = { ...job!, passes: { ...job!.passes } };
  for (const speaker of ["rasta", "cheff"] as const) {
    const pass = next.passes?.[speaker];
    if (!pass?.taskId || pass.url) continue;
    const polled = await viduJson("GET", `/ent/v2/tasks/${encodeURIComponent(pass.taskId)}/creations`);
    const state = viduState(polled.json);
    const credits = typeof polled.json.credits === "number" ? polled.json.credits : pass.credits ?? null;
    if (state === "failed" || state === "error") {
      const detail = typeof polled.json.err_code === "string" ? polled.json.err_code : "";
      next.status = "failed";
      next.error = detail ? `VIDU_LIPSYNC_${speaker}_FAILED:${detail}` : `VIDU_LIPSYNC_${speaker}_FAILED`;
      next.passes = { ...next.passes, [speaker]: { ...pass, credits, error: next.error } };
      await saveJob(input.projectId, next);
      return { ok: true as const, job: publicJob(next) };
    }
    const url = creationUrl(polled.json);
    if (state !== "success" || !url) {
      next.passes = { ...next.passes, [speaker]: { ...pass, credits } };
      continue;
    }
    const video = await downloadStudioMedia(url);
    const body = Buffer.from(await video.arrayBuffer());
    const stored = await persistQuotaCheckedBlob(input.user.id, {
      pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-dialogue-lipsync-${speaker}.mp4`,
      body,
      contentType: "video/mp4",
      allowOverwrite: true,
      context: { projectId: input.projectId, uploadTarget: `trial-dialogue-lipsync-${speaker}`, provider: "vidu" },
    });
    const gated = await withStudioCreditGate({
      user: input.user,
      actionType: "lipsync_talking_avatar",
      projectId: input.projectId,
      confirmed: true,
      overrideCredits: LIPSYNC_HC,
      relatedJobId: pass.taskId,
      storage: { kind: "none" },
      execute: async () => ({ ok: true }),
      buildCostEvent: () => ({
        provider: "vidu",
        costActionType: COST_ACTION.VIDU_RENDER,
        unitType: credits != null ? COST_UNIT.CREDITS : COST_UNIT.REQUEST,
        unitsUsed: credits ?? 1,
        unitCostUsd: UNIT_COST_USD.vidu_credit,
        userId: input.user.id,
        projectId: input.projectId,
        relatedJobId: pass.taskId,
        isEstimated: true,
        estimateReason: credits != null ? "provider_reported_credits_invoice_missing" : "invoice_missing",
        metadataJson: { invoicedUsd: null, test: "comedy_dialogue_lipsync", speaker, measuredCredits: credits },
      }),
    });
    next.passes = {
      ...next.passes,
      [speaker]: {
        ...pass,
        url: stored.url,
        credits,
        hc: "blocked" in gated ? null : gated.estimatedCredits ?? LIPSYNC_HC,
        error: "blocked" in gated ? "LIPSYNC_CHARGE_FAILED" : undefined,
      },
    };
  }
  const both = Boolean(next.passes?.rasta?.url && next.passes?.cheff?.url);
  next.status = both ? "speaking_ready" : "lipsync_running";
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

const SFX_PROMPTS = {
  rustle: { prompt: "One short soft rustle of dry plant flowers lifted in a hand. No voices, no music, no footsteps.", durationSeconds: 1.2 },
  garden: { prompt: "Quiet sunny garden ambience, soft wind and a few distant birds. No music, no voices, no footsteps.", durationSeconds: 8 },
} as const;

export async function storeDialoguePlayback(input: {
  user: SessionUser;
  projectId: string;
  body: Buffer;
}) {
  if (input.body.length < 1000) return { ok: false as const, status: 400, code: "PLAYBACK_REQUIRED" };
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job) return { ok: false as const, status: 404, code: "PROJECT_NOT_FOUND" };
  const stored = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-dialogue-playback.mp4`,
    body: input.body,
    contentType: "video/mp4",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-dialogue-playback", provider: "ffmpeg" },
  });
  const next: DirectedDialogueJob = { ...job, playbackUrl: stored.url };
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

export async function storeProofSlice(input: {
  user: SessionUser;
  projectId: string;
  speaker: string;
  body: Buffer;
}) {
  if (!isSpeaker(input.speaker) || input.body.length < 1000) {
    return { ok: false as const, status: 400, code: "SLICE_REQUIRED" };
  }
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.proofMotionUrl) return { ok: false as const, status: 409, code: "PROOF_MOTION_REQUIRED" };
  const stored = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-dialogue-proof-slice-${input.speaker}.mp4`,
    body: input.body,
    contentType: "video/mp4",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: `trial-dialogue-proof-slice-${input.speaker}`, provider: "ffmpeg" },
  });
  const next: DirectedDialogueJob = {
    ...job,
    proofSlices: { ...job.proofSlices, [input.speaker]: stored.url },
  };
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

export async function storeProofPlayback(input: {
  user: SessionUser;
  projectId: string;
  body: Buffer;
}) {
  if (input.body.length < 1000) return { ok: false as const, status: 400, code: "PLAYBACK_REQUIRED" };
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job) return { ok: false as const, status: 404, code: "PROJECT_NOT_FOUND" };
  const stored = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-dialogue-proof-playback.mp4`,
    body: input.body,
    contentType: "video/mp4",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-dialogue-proof-playback", provider: "ffmpeg" },
  });
  const next: DirectedDialogueJob = { ...job, proofPlaybackUrl: stored.url };
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

function proofSpeechUrl(handoff: Handoff, speaker: SpeakerId): string | null {
  if (speaker === "cheff") return handoff.directedDialogue?.pronunciationUrl ?? null;
  const trial = handoff.performanceTrials?.[`${SPEAKERS.rasta.lineId}-${SPEAKERS.rasta.modelId}`]?.audioUrl;
  return typeof trial === "string" ? trial : null;
}

/** Extract one PNG frame with ffmpeg, then crop it. An MP4 is never passed to Sharp. */
export async function prepareProofFaceFrames(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.proofSlices?.rasta || !job.proofSlices.cheff) {
    return { ok: false as const, status: 409, code: "SLICE_REQUIRED" };
  }
  const next: DirectedDialogueJob = { ...job, proofFace: { ...job.proofFace } };
  for (const speaker of ["rasta", "cheff"] as const) {
    if (next.proofFace?.[speaker]) continue;
    const frame = await faceStill(input.user.id, input.projectId, speaker, next.proofSlices?.[speaker], "proof");
    if (!frame) return { ok: false as const, status: 409, code: "FACE_FRAME_REQUIRED", speaker };
    next.proofFace = { ...next.proofFace, [speaker]: frame.url };
  }
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

export async function startProofLipsync(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.proofMotionUrl) return { ok: false as const, status: 409, code: "PROOF_MOTION_REQUIRED" };
  const next: DirectedDialogueJob = { ...job, proofPasses: { ...job.proofPasses } };
  let missing = "";
  for (const speaker of ["rasta", "cheff"] as const) {
    const existing = next.proofPasses?.[speaker];
    if (existing?.url || (existing?.taskId && !existing?.error)) continue;
    const slice = next.proofSlices?.[speaker];
    const audio = proofSpeechUrl(handoff, speaker);
    let ref = next.proofFace?.[speaker] ?? null;
    if (!ref) {
      const local = await faceStill(input.user.id, input.projectId, speaker, slice, "proof");
      ref = local?.url ?? null;
      if (ref) next.proofFace = { ...next.proofFace, [speaker]: ref };
    }
    if (!ref) {
      const handed = await requestWorkerDialogueFaceFrames({
        userId: input.user.id,
        projectId: input.projectId,
        slot: "proof",
      });
      if (handed.ok) {
        const refreshed = await readOwned(input.user.id, input.projectId);
        ref = refreshed?.directedDialogue?.proofFace?.[speaker] ?? null;
        if (ref) next.proofFace = { ...next.proofFace, [speaker]: ref };
      }
    }
    if (!slice || !audio || !ref) {
      missing = !slice ? "SLICE_REQUIRED" : !audio ? "PROOF_AUDIO_REQUIRED" : "FACE_FRAME_REQUIRED";
      continue;
    }
    const started = await viduJson("POST", "/ent/v2/lip-sync", {
      video_url: slice,
      audio_url: audio,
      ref_photo_url: ref,
    });
    if (!started.ok || typeof started.json.task_id !== "string") {
      const detail = typeof started.json.err_code === "string" ? started.json.err_code : String(started.status);
      next.error = `VIDU_PROOF_LIPSYNC_${speaker}_${detail}`;
      next.proofPasses = {
        ...next.proofPasses,
        [speaker]: { error: next.error, credits: typeof started.json.credits === "number" ? started.json.credits : null, refSource: "video-frame" },
      };
      await saveJob(input.projectId, next);
      return { ok: false as const, status: 502, code: next.error, job: publicJob(next) };
    }
    next.proofFace = { ...next.proofFace, [speaker]: ref };
    next.proofPasses = {
      ...next.proofPasses,
      [speaker]: {
        taskId: started.json.task_id,
        credits: typeof started.json.credits === "number" ? started.json.credits : null,
        refSource: "video-frame",
      },
    };
    await saveJob(input.projectId, next);
  }
  if (!next.proofPasses?.rasta?.taskId && !next.proofPasses?.cheff?.taskId) {
    return { ok: false as const, status: 409, code: missing || "SLICE_REQUIRED", job: publicJob(next) };
  }
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

export async function advanceProofLipsync(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.proofPasses?.rasta?.taskId && !job?.proofPasses?.cheff?.taskId) {
    return { ok: false as const, status: 404, code: "PROOF_LIPSYNC_NOT_STARTED" };
  }
  const next: DirectedDialogueJob = { ...job!, proofPasses: { ...job!.proofPasses } };
  for (const speaker of ["rasta", "cheff"] as const) {
    const pass = next.proofPasses?.[speaker];
    if (!pass?.taskId || pass.url) continue;
    const polled = await viduJson("GET", `/ent/v2/tasks/${encodeURIComponent(pass.taskId)}/creations`);
    const state = viduState(polled.json);
    const credits = typeof polled.json.credits === "number" ? polled.json.credits : pass.credits ?? null;
    if (state === "failed" || state === "error") {
      const detail = typeof polled.json.err_code === "string" ? polled.json.err_code : "";
      next.error = detail ? `VIDU_PROOF_LIPSYNC_${speaker}_FAILED:${detail}` : `VIDU_PROOF_LIPSYNC_${speaker}_FAILED`;
      next.proofPasses = { ...next.proofPasses, [speaker]: { ...pass, credits, error: next.error } };
      await saveJob(input.projectId, next);
      return { ok: true as const, job: publicJob(next) };
    }
    const url = creationUrl(polled.json);
    if (state !== "success" || !url) {
      next.proofPasses = { ...next.proofPasses, [speaker]: { ...pass, credits } };
      continue;
    }
    const video = await downloadStudioMedia(url);
    const body = Buffer.from(await video.arrayBuffer());
    const stored = await persistQuotaCheckedBlob(input.user.id, {
      pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-dialogue-proof-lipsync-${speaker}.mp4`,
      body,
      contentType: "video/mp4",
      allowOverwrite: true,
      context: { projectId: input.projectId, uploadTarget: `trial-dialogue-proof-lipsync-${speaker}`, provider: "vidu" },
    });
    const gated = await withStudioCreditGate({
      user: input.user,
      actionType: "lipsync_talking_avatar",
      projectId: input.projectId,
      confirmed: true,
      overrideCredits: LIPSYNC_HC,
      relatedJobId: pass.taskId,
      storage: { kind: "none" },
      execute: async () => ({ ok: true }),
      buildCostEvent: () => ({
        provider: "vidu",
        costActionType: COST_ACTION.VIDU_RENDER,
        unitType: credits != null ? COST_UNIT.CREDITS : COST_UNIT.REQUEST,
        unitsUsed: credits ?? 1,
        unitCostUsd: UNIT_COST_USD.vidu_credit,
        userId: input.user.id,
        projectId: input.projectId,
        relatedJobId: pass.taskId,
        isEstimated: true,
        estimateReason: credits != null ? "provider_reported_credits_invoice_missing" : "invoice_missing",
        metadataJson: { invoicedUsd: null, test: "comedy_dialogue_proof_lipsync", speaker, measuredCredits: credits },
      }),
    });
    next.proofPasses = {
      ...next.proofPasses,
      [speaker]: {
        ...pass,
        url: stored.url,
        credits,
        hc: "blocked" in gated ? null : gated.estimatedCredits ?? LIPSYNC_HC,
        error: "blocked" in gated ? "LIPSYNC_CHARGE_FAILED" : undefined,
      },
    };
  }
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

/** Stores the CHEFF-only crop and its single-face reference. Does not start a provider call. */
export async function storeIsolatedCheffInput(input: {
  user: SessionUser;
  projectId: string;
  video: Buffer;
  ref: Buffer;
}) {
  if (input.video.length < 1000 || input.ref.length < 1000) {
    return { ok: false as const, status: 400, code: "ISOLATE_REQUIRED" };
  }
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job) return { ok: false as const, status: 404, code: "PROJECT_NOT_FOUND" };
  const video = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-dialogue-cheff-isolate.mp4`,
    body: input.video,
    contentType: "video/mp4",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-dialogue-cheff-isolate", provider: "ffmpeg" },
  });
  const ref = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-dialogue-cheff-isolate-ref.png`,
    body: input.ref,
    contentType: "image/png",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-dialogue-cheff-isolate-ref", provider: "ffmpeg" },
  });
  const next: DirectedDialogueJob = {
    ...job,
    proofCheffIsolateUrl: video.url,
    proofCheffIsolateRefUrl: ref.url,
  };
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

/** One lipsync of the CHEFF-only crop. Does not replace the rejected two-face result. */
export async function startIsolatedCheffLipsync(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.proofCheffIsolateUrl || !job.proofCheffIsolateRefUrl || !job.pronunciationUrl) {
    return { ok: false as const, status: 409, code: "ISOLATE_REQUIRED" };
  }
  if (job.proofCheffIsolateTaskId || job.proofCheffLipsyncUrl) {
    return { ok: true as const, already: true, job: publicJob(job) };
  }
  const started = await viduJson("POST", "/ent/v2/lip-sync", {
    video_url: job.proofCheffIsolateUrl,
    audio_url: job.pronunciationUrl,
    ref_photo_url: job.proofCheffIsolateRefUrl,
  });
  if (!started.ok || typeof started.json.task_id !== "string") {
    const detail = typeof started.json.err_code === "string" ? started.json.err_code : String(started.status);
    const next: DirectedDialogueJob = {
      ...job,
      proofCheffIsolateError: `VIDU_CHEFF_ISOLATE_${detail}`,
      proofCheffIsolateCredits: typeof started.json.credits === "number" ? started.json.credits : null,
    };
    await saveJob(input.projectId, next);
    return { ok: false as const, status: 502, code: next.proofCheffIsolateError, job: publicJob(next) };
  }
  const next: DirectedDialogueJob = {
    ...job,
    proofCheffIsolateTaskId: started.json.task_id,
    proofCheffIsolateCredits: typeof started.json.credits === "number" ? started.json.credits : null,
    proofCheffIsolateError: undefined,
  };
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

export async function advanceIsolatedCheffLipsync(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.proofCheffIsolateTaskId) {
    return { ok: false as const, status: 404, code: "ISOLATE_NOT_STARTED" };
  }
  if (job.proofCheffLipsyncUrl) {
    return { ok: true as const, already: true, job: publicJob(job) };
  }
  const polled = await viduJson("GET", `/ent/v2/tasks/${encodeURIComponent(job.proofCheffIsolateTaskId)}/creations`);
  const state = viduState(polled.json);
  const credits = typeof polled.json.credits === "number" ? polled.json.credits : job.proofCheffIsolateCredits ?? null;
  if (state === "failed" || state === "error") {
    const detail = typeof polled.json.err_code === "string" ? polled.json.err_code : "";
    const next: DirectedDialogueJob = {
      ...job,
      proofCheffIsolateCredits: credits,
      proofCheffIsolateError: detail ? `VIDU_CHEFF_ISOLATE_FAILED:${detail}` : "VIDU_CHEFF_ISOLATE_FAILED",
    };
    await saveJob(input.projectId, next);
    return { ok: true as const, job: publicJob(next) };
  }
  const url = creationUrl(polled.json);
  if (state !== "success" || !url) {
    const next: DirectedDialogueJob = { ...job, proofCheffIsolateCredits: credits };
    await saveJob(input.projectId, next);
    return { ok: true as const, pending: true, job: publicJob(next) };
  }
  const video = await downloadStudioMedia(url);
  const body = Buffer.from(await video.arrayBuffer());
  const stored = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-dialogue-cheff-isolate-lipsync.mp4`,
    body,
    contentType: "video/mp4",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-dialogue-cheff-isolate-lipsync", provider: "vidu" },
  });
  const gated = await withStudioCreditGate({
    user: input.user,
    actionType: "lipsync_talking_avatar",
    projectId: input.projectId,
    confirmed: true,
    overrideCredits: LIPSYNC_HC,
    relatedJobId: job.proofCheffIsolateTaskId,
    storage: { kind: "none" },
    execute: async () => ({ ok: true }),
    buildCostEvent: () => ({
      provider: "vidu",
      costActionType: COST_ACTION.VIDU_RENDER,
      unitType: credits != null ? COST_UNIT.CREDITS : COST_UNIT.REQUEST,
      unitsUsed: credits ?? 1,
      unitCostUsd: UNIT_COST_USD.vidu_credit,
      userId: input.user.id,
      projectId: input.projectId,
      relatedJobId: job.proofCheffIsolateTaskId,
      isEstimated: true,
      estimateReason: credits != null ? "provider_reported_credits_invoice_missing" : "invoice_missing",
      metadataJson: {
        invoicedUsd: null,
        test: "comedy_cheff_isolate_lipsync",
        measuredCredits: credits,
        catalogHc: LIPSYNC_HC,
        durationRule: "20 credits per 5 seconds",
      },
    }),
  });
  const next: DirectedDialogueJob = {
    ...job,
    proofCheffLipsyncUrl: stored.url,
    proofCheffIsolateCredits: credits,
    proofCheffIsolateHc: "blocked" in gated ? null : gated.estimatedCredits ?? LIPSYNC_HC,
    proofCheffIsolateError: "blocked" in gated ? "LIPSYNC_CHARGE_FAILED" : undefined,
  };
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

export async function storeCheffRestore(input: { user: SessionUser; projectId: string; body: Buffer }) {
  if (input.body.length < 1000) return { ok: false as const, status: 400, code: "PLAYBACK_REQUIRED" };
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job) return { ok: false as const, status: 404, code: "PROJECT_NOT_FOUND" };
  const stored = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-dialogue-cheff-restore.mp4`,
    body: input.body,
    contentType: "video/mp4",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-dialogue-cheff-restore", provider: "ffmpeg" },
  });
  const next: DirectedDialogueJob = { ...job, proofCheffRestoreUrl: stored.url };
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

export async function storeCheffMouth(input: { user: SessionUser; projectId: string; body: Buffer }) {
  if (input.body.length < 1000) return { ok: false as const, status: 400, code: "PLAYBACK_REQUIRED" };
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job) return { ok: false as const, status: 404, code: "PROJECT_NOT_FOUND" };
  const stored = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-dialogue-cheff-mouth.mp4`,
    body: input.body,
    contentType: "video/mp4",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-dialogue-cheff-mouth", provider: "ffmpeg" },
  });
  const next: DirectedDialogueJob = { ...job, proofCheffMouthUrl: stored.url };
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

/** Stores the time-aligned comparison. Does not call a provider or charge HC. */
export async function storeCheffCompare(input: { user: SessionUser; projectId: string; body: Buffer }) {
  if (input.body.length < 1000) return { ok: false as const, status: 400, code: "PLAYBACK_REQUIRED" };
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job) return { ok: false as const, status: 404, code: "PROJECT_NOT_FOUND" };
  const stored = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-dialogue-cheff-compare.mp4`,
    body: input.body,
    contentType: "video/mp4",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-dialogue-cheff-compare", provider: "ffmpeg" },
  });
  const next: DirectedDialogueJob = { ...job, proofCheffCompareUrl: stored.url };
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

const SYNC3_FREE_CAP = 3;

async function saveRemoteFile(url: string, file: string) {
  const response = await downloadStudioMedia(url);
  if (!response.ok) return false;
  await writeFile(file, Buffer.from(await response.arrayBuffer()));
  return true;
}

async function probeJson(binary: string, file: string, entries: string, video: boolean) {
  const args = ["-v", "error"];
  if (video) args.push("-select_streams", "v:0");
  args.push("-show_entries", entries, "-of", "json", file);
  const probed = await runFfmpegCapture(binary, args, { timeoutMs: 30_000 });
  if (probed.code !== 0) return null;
  try {
    return JSON.parse(probed.output) as {
      streams?: Array<{ width?: number; height?: number; r_frame_rate?: string; nb_frames?: string; duration?: string }>;
      format?: { duration?: string };
    };
  } catch {
    return null;
  }
}

function punchlineSourceMatches(json: {
  streams?: Array<{ width?: number; height?: number; r_frame_rate?: string; nb_frames?: string }>;
}) {
  const stream = json.streams?.[0];
  if (!stream) return false;
  const [num, den] = (stream.r_frame_rate ?? "0/1").split("/").map(Number);
  const fps = den ? num / den : num;
  return (
    stream.width === SYNC3_PUNCHLINE_SELECTION.width &&
    stream.height === SYNC3_PUNCHLINE_SELECTION.height &&
    Math.round(fps) === SYNC3_PUNCHLINE_SELECTION.frameRate &&
    Number(stream.nb_frames) === SYNC3_PUNCHLINE_SELECTION.frames
  );
}

/**
 * One free sync-3 generation of the stored punchline source.
 * Does not debit HC and does not start a second generation.
 */
export async function startSync3Proof(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job) return { ok: false as const, status: 404, code: "PROJECT_NOT_FOUND" };
  if (job.proofSync3TaskId || job.proofSync3Url) {
    return { ok: true as const, already: true, job: publicJob(job) };
  }
  if (!syncApiKeyPresent()) return { ok: false as const, status: 409, code: "SYNC_NOT_CONFIGURED" };
  const videoUrl = job.proofSlices?.cheff;
  const audioUrl = job.pronunciationUrl;
  if (!videoUrl || !audioUrl) return { ok: false as const, status: 409, code: "SYNC3_SOURCE_REQUIRED" };

  const dir = await mkdtemp(path.join(tmpdir(), "sync3-"));
  try {
    const videoFile = path.join(dir, "source.mp4");
    const audioFile = path.join(dir, "voice.mp3");
    if (!(await saveRemoteFile(videoUrl, videoFile)) || !(await saveRemoteFile(audioUrl, audioFile))) {
      return { ok: false as const, status: 502, code: "SYNC3_SOURCE_UNREADABLE" };
    }
    let sourceMatches = false;
    try {
      const ffprobe = await requireFfprobePath();
      const video = await probeJson(ffprobe, videoFile, "stream=width,height,r_frame_rate,nb_frames,duration", true);
      const audio = await probeJson(ffprobe, audioFile, "format=duration", false);
      const audioSeconds = Number(audio?.format?.duration ?? 0);
      sourceMatches = Boolean(video && punchlineSourceMatches(video) && audioSeconds >= 2.2 && audioSeconds <= 2.6);
    } catch (error) {
      if (!(error instanceof VideoToolsMissingError)) throw error;
      sourceMatches = punchlineContainersMatch(await readFile(videoFile), await readFile(audioFile));
    }
    if (!sourceMatches) return { ok: false as const, status: 409, code: "SYNC3_SOURCE_MISMATCH" };
    const models = await listSyncModels();
    if (!models.ok) return { ok: false as const, status: 502, code: models.code };
    if (models.data.length === 0) return { ok: false as const, status: 502, code: "SYNC_MODELS_UNREADABLE" };
    if (!models.data.includes(SYNC3_MODEL)) {
      return { ok: false as const, status: 409, code: "SYNC3_UNAVAILABLE", models: models.data };
    }
    const used = await listSyncGenerationCount();
    if (!used.ok) return { ok: false as const, status: 502, code: used.code };
    if (used.data >= SYNC3_FREE_CAP) return { ok: false as const, status: 409, code: "SYNC3_FREE_CAP" };

    let sourceUrl: string | undefined;
    let frameUrl: string | undefined;
    try {
      const ffmpeg = await requireFfmpegPath();
      const frameFile = path.join(dir, "frame.png");
      const sourceFile = path.join(dir, "source-audio.mp4");
      const framed = await runFfmpegCapture(ffmpeg, [
        "-v", "error", "-i", videoFile, "-vf", `select=eq(n\\,${SYNC3_PUNCHLINE_SELECTION.frameNumber})`, "-frames:v", "1", frameFile,
      ], { timeoutMs: 30_000 });
      const mixed = await runFfmpegCapture(ffmpeg, [
        "-v", "error", "-i", videoFile, "-i", audioFile, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-shortest", sourceFile,
      ], { timeoutMs: 30_000 });
      if (framed.code !== 0 || mixed.code !== 0) return { ok: false as const, status: 502, code: "SYNC3_PREPARE_FAILED" };
      const [x, y] = SYNC3_PUNCHLINE_SELECTION.coordinates;
      const marked = await sharp(frameFile)
        .composite([{
          input: Buffer.from(
            `<svg width="${SYNC3_PUNCHLINE_SELECTION.width}" height="${SYNC3_PUNCHLINE_SELECTION.height}"><circle cx="${x}" cy="${y}" r="18" fill="none" stroke="white" stroke-width="4"/></svg>`,
          ),
          top: 0,
          left: 0,
        }])
        .png()
        .toBuffer();
      const frame = await persistQuotaCheckedBlob(input.user.id, {
        pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-sync3-frame.png`,
        body: marked,
        contentType: "image/png",
        allowOverwrite: true,
        context: { projectId: input.projectId, uploadTarget: "trial-sync3-frame", provider: "ffmpeg" },
      });
      const source = await persistQuotaCheckedBlob(input.user.id, {
        pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-sync3-source.mp4`,
        body: await readFile(sourceFile),
        contentType: "video/mp4",
        allowOverwrite: true,
        context: { projectId: input.projectId, uploadTarget: "trial-sync3-source", provider: "ffmpeg" },
      });
      sourceUrl = source.url;
      frameUrl = frame.url;
    } catch (error) {
      if (!(error instanceof VideoToolsMissingError)) throw error;
    }
    const created = await createSync3Generation({
      videoUrl,
      audioUrl,
      frameNumber: SYNC3_PUNCHLINE_SELECTION.frameNumber,
      coordinates: SYNC3_PUNCHLINE_SELECTION.coordinates,
      idempotencyKey: `hc-${input.projectId}-sync3-punchline`,
    });
    if (!created.ok) {
      const failed: DirectedDialogueJob = {
        ...job,
        ...(sourceUrl ? { proofSync3SourceUrl: sourceUrl } : {}),
        ...(frameUrl ? { proofSync3FrameUrl: frameUrl } : {}),
        proofSync3Error: created.code,
        proofSync3Hc: 0,
        proofSync3ProviderUsd: 0,
        proofSync3GenerationsBefore: used.data,
      };
      await saveJob(input.projectId, failed);
      return { ok: false as const, status: 502, code: created.code, job: publicJob(failed) };
    }
    const next: DirectedDialogueJob = {
      ...job,
      proofSync3TaskId: created.data.id,
      proofSync3Status: created.data.status,
      ...(sourceUrl ? { proofSync3SourceUrl: sourceUrl } : {}),
      ...(frameUrl ? { proofSync3FrameUrl: frameUrl } : {}),
      proofSync3Hc: 0,
      proofSync3ProviderUsd: 0,
      proofSync3GenerationsBefore: used.data,
      proofSync3Error: undefined,
    };
    await saveJob(input.projectId, next);
    return { ok: true as const, job: publicJob(next) };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function advanceSync3Proof(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.proofSync3TaskId) return { ok: false as const, status: 404, code: "SYNC3_NOT_STARTED" };
  if (job.proofSync3Url) return { ok: true as const, already: true, job: publicJob(job) };
  const read = await readSyncGeneration(job.proofSync3TaskId);
  if (!read.ok) {
    const next: DirectedDialogueJob = { ...job, proofSync3Error: read.code };
    await saveJob(input.projectId, next);
    return { ok: false as const, status: 502, code: read.code, job: publicJob(next) };
  }
  if (read.data.status !== "COMPLETED" && read.data.status !== "FAILED" && read.data.status !== "REJECTED" && read.data.status !== "NO_OP") {
    const next: DirectedDialogueJob = { ...job, proofSync3Status: read.data.status };
    await saveJob(input.projectId, next);
    return { ok: true as const, pending: true, job: publicJob(next) };
  }
  if (read.data.status !== "COMPLETED" || !read.data.outputUrl) {
    const next: DirectedDialogueJob = {
      ...job,
      proofSync3Status: read.data.status,
      proofSync3Error: read.data.errorCode ?? read.data.status,
    };
    await saveJob(input.projectId, next);
    return { ok: true as const, job: publicJob(next) };
  }
  const video = await downloadStudioMedia(read.data.outputUrl);
  if (!video.ok) return { ok: false as const, status: 502, code: "SYNC3_OUTPUT_UNREADABLE" };
  const stored = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-sync3-lipsync.mp4`,
    body: Buffer.from(await video.arrayBuffer()),
    contentType: "video/mp4",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-sync3-lipsync", provider: "sync" },
  });
  const after = await listSyncGenerationCount();
  const next: DirectedDialogueJob = {
    ...job,
    proofSync3Url: stored.url,
    proofSync3Status: "COMPLETED",
    proofSync3Error: undefined,
    proofSync3Hc: 0,
    proofSync3ProviderUsd: 0,
    proofSync3GenerationsAfter: after.ok ? after.data : null,
  };
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

function cheffFaceLink(boxes: FaceBox[], source: SpeakerFaceLink["source"]): SpeakerFaceLink {
  const voice = APPROVED_CHARACTER_VOICES[CHEFF_CHARACTER_ID];
  return {
    characterId: CHEFF_CHARACTER_ID,
    speaker: "cheff",
    voiceId: voice?.voiceId ?? "",
    interval: { startSeconds: 0, endSeconds: 2.4 },
    width: CHEFF_FACE_WIDTH,
    height: CHEFF_FACE_HEIGHT,
    frames: CHEFF_FACE_FRAMES,
    boxes,
    source,
    videoKind: "isolate",
  };
}

function acceptedFaceBoxes(boxes: unknown): FaceBox[] | null {
  if (!Array.isArray(boxes) || boxes.length !== CHEFF_FACE_FRAMES) return null;
  const parsed: FaceBox[] = [];
  for (const box of boxes) {
    if (!Array.isArray(box) || box.length !== 4 || box.some((value) => !Number.isInteger(value))) return null;
    parsed.push([box[0], box[1], box[2], box[3]]);
  }
  return faceTrackInside(parsed, CHEFF_FACE_WIDTH, CHEFF_FACE_HEIGHT) ? parsed : null;
}

/**
 * Frames, face boxes and the marked control video. The unmarked isolate stays the provider input.
 * MediaPipe is not used: it does not return landmarks for these stylized faces.
 */
export async function prepareCheffSpeakerFace(input: { userId: string; projectId: string }) {
  const handoff = await readOwned(input.userId, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.proofCheffIsolateUrl || !job.pronunciationUrl) {
    return { ok: false as const, status: 409, code: "SYNC3_SOURCE_REQUIRED" };
  }
  if (job.speakerFace && job.proofSync3BoxControlUrl && acceptedFaceBoxes(job.speakerFace.boxes)) {
    return { ok: true as const, already: true, job: publicJob(job) };
  }
  const dir = await mkdtemp(path.join(tmpdir(), "cheff-face-"));
  try {
    const videoFile = path.join(dir, "isolate.mp4");
    const audioFile = path.join(dir, "voice.mp3");
    if (!(await saveRemoteFile(job.proofCheffIsolateUrl, videoFile)) || !(await saveRemoteFile(job.pronunciationUrl, audioFile))) {
      return { ok: false as const, status: 502, code: "SYNC3_SOURCE_UNREADABLE" };
    }
    const ffmpeg = await requireFfmpegPath();
    const framesDir = path.join(dir, "frames");
    await mkdir(framesDir);
    const extracted = await runFfmpegCapture(ffmpeg, [
      "-y", "-i", videoFile, "-vsync", "0", path.join(framesDir, "frame-%02d.png"),
    ], { timeoutMs: 60_000 });
    if (extracted.code !== 0) return { ok: false as const, status: 502, code: "SPEAKER_FACE_FAILED" };
    const boxes: FaceBox[] = [];
    for (let frame = 1; frame <= CHEFF_FACE_FRAMES; frame += 1) {
      const file = path.join(framesDir, `frame-${String(frame).padStart(2, "0")}.png`);
      const png = await readFile(file);
      const raw = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const search = speakerSearch(raw.info.width, raw.info.height, "solo");
      const box = faceBoxFromRgba(raw.data, raw.info.width, raw.info.height, raw.info.channels, search);
      if (!box) return { ok: false as const, status: 409, code: "SPEAKER_FACE_UNCLEAR" };
      const [x1, y1, x2, y2] = box;
      const marked = await sharp(png).composite([{
        input: Buffer.from(
          `<svg width="${raw.info.width}" height="${raw.info.height}"><rect x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" fill="none" stroke="white" stroke-width="4"/></svg>`,
        ),
        top: 0,
        left: 0,
      }]).png().toBuffer();
      await writeFile(path.join(framesDir, `marked-${String(frame).padStart(2, "0")}.png`), marked);
      boxes.push(box);
    }
    if (!acceptedFaceBoxes(boxes)) return { ok: false as const, status: 409, code: "SPEAKER_FACE_UNCLEAR" };
    const controlFile = path.join(dir, "control.mp4");
    const mixed = await runFfmpegCapture(ffmpeg, [
      "-y", "-framerate", "24", "-i", path.join(framesDir, "marked-%02d.png"), "-i", audioFile,
      "-map", "0:v:0", "-map", "1:a:0", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", controlFile,
    ], { timeoutMs: 60_000 });
    if (mixed.code !== 0) return { ok: false as const, status: 502, code: "SPEAKER_FACE_FAILED" };
    const stored = await persistQuotaCheckedBlob(input.userId, {
      pathname: `studio/${input.userId}/comedy/${input.projectId}/trial-sync3-face-control.mp4`,
      body: await readFile(controlFile),
      contentType: "video/mp4",
      allowOverwrite: true,
      context: { projectId: input.projectId, uploadTarget: "trial-sync3-face-control", provider: "ffmpeg" },
    });
    const next: DirectedDialogueJob = {
      ...job,
      speakerFace: cheffFaceLink(boxes, "proposed"),
      proofSync3BoxControlUrl: stored.url,
    };
    await saveJob(input.projectId, next);
    return { ok: true as const, already: false, job: publicJob(next) };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * One additional sync-3 generation. Uses bounding boxes and keeps the 2.40s recording.
 * Does not repeat the rejected point selection and does not debit HC.
 */
export async function startSync3BoxProof(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job) return { ok: false as const, status: 404, code: "PROJECT_NOT_FOUND" };
  if (job.proofSync3BoxAttempted || job.proofSync3BoxTaskId || job.proofSync3BoxUrl) {
    return { ok: true as const, already: true, job: publicJob(job), account: job.proofSync3Account ?? null };
  }
  if (!syncApiKeyPresent()) return { ok: false as const, status: 409, code: "SYNC_NOT_CONFIGURED" };
  const videoUrl = job.proofCheffIsolateUrl;
  const audioUrl = job.pronunciationUrl;
  if (!videoUrl || !audioUrl) return { ok: false as const, status: 409, code: "SYNC3_SOURCE_REQUIRED" };
  const account = await readSyncAccount();
  if (!account.ok) return { ok: false as const, status: 502, code: account.code };
  const remaining = account.data.billingModel === "free" ? freeGenerationsRemaining(account.data.freeAllowance) : null;
  const allowanceCode = account.data.billingModel !== "free"
    ? "SYNC_NOT_FREE"
    : remaining == null
      ? "SYNC_ALLOWANCE_UNKNOWN"
      : remaining < 1
        ? "SYNC_FREE_CAP"
        : null;
  const models = await listSyncModels();

  let boxes = acceptedFaceBoxes(job.speakerFace?.boxes);
  let controlUrl = job.proofSync3BoxControlUrl;
  if (!boxes || !controlUrl) {
    const worker = await requestWorkerSpeakerFace({ userId: input.user.id, projectId: input.projectId });
    if (worker.ok) {
      const fresh = await readOwned(input.user.id, input.projectId);
      boxes = acceptedFaceBoxes(fresh?.directedDialogue?.speakerFace?.boxes);
      controlUrl = fresh?.directedDialogue?.proofSync3BoxControlUrl;
    }
  }
  if (!boxes || !controlUrl) {
    const video = await downloadStudioMedia(videoUrl);
    if (!video.ok) return { ok: false as const, status: 502, code: "SYNC3_SOURCE_UNREADABLE", account: account.data };
    const bytes = Buffer.from(await video.arrayBuffer());
    const geometry = mp4VideoGeometry(bytes);
    const hash = createHash("sha256").update(bytes).digest("hex");
    const known = hash === CHEFF_ISOLATE_SHA256
      && geometry?.width === CHEFF_FACE_WIDTH
      && geometry.height === CHEFF_FACE_HEIGHT
      && geometry.frames === CHEFF_FACE_FRAMES
      && Math.round(geometry.fps) === 24;
    if (!known || !acceptedFaceBoxes(CHEFF_ISOLATE_TRACK)) {
      return { ok: false as const, status: 409, code: "WORKER_FACE_NOT_DEPLOYED", account: account.data };
    }
    const stored = await persistQuotaCheckedBlob(input.user.id, {
      pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-sync3-face-control.mp4`,
      body: await readFile(path.join(process.cwd(), "src/server/lipsync/fixtures/cheff-face-control.mp4")),
      contentType: "video/mp4",
      allowOverwrite: true,
      context: { projectId: input.projectId, uploadTarget: "trial-sync3-face-control", provider: "ffmpeg" },
    });
    boxes = CHEFF_ISOLATE_TRACK;
    controlUrl = stored.url;
  }
  if (!boxes || !controlUrl) {
    return { ok: false as const, status: 409, code: "SPEAKER_FACE_UNCLEAR", account: account.data };
  }
  const prepared: DirectedDialogueJob = {
    ...job,
    speakerFace: cheffFaceLink(boxes, job.speakerFace?.source ?? "proposed"),
    proofSync3BoxControlUrl: controlUrl,
    proofSync3Account: account.data,
  };
  await saveJob(input.projectId, prepared);
  if (allowanceCode || !models.ok || models.data.length === 0 || !models.data.includes(SYNC3_MODEL)) {
    const code = allowanceCode ?? (!models.ok ? models.code : models.data.length === 0 ? "SYNC_MODELS_UNREADABLE" : "SYNC3_UNAVAILABLE");
    return { ok: false as const, status: allowanceCode ? 409 : 502, code, account: account.data, job: publicJob(prepared) };
  }
  const created = await createSync3BoxGeneration({
    videoUrl,
    audioUrl,
    boundingBoxes: boxes,
    idempotencyKey: `hc-${input.projectId}-sync3-boxes`,
  });
  if (!created.ok) {
    const failed: DirectedDialogueJob = {
      ...prepared,
      proofSync3BoxAttempted: true,
      proofSync3BoxError: created.code,
      proofSync3BoxHc: 0,
      proofSync3BoxProviderUsd: 0,
    };
    await saveJob(input.projectId, failed);
    return { ok: false as const, status: 502, code: created.code, account: account.data, job: publicJob(failed) };
  }
  const next: DirectedDialogueJob = {
    ...prepared,
    proofSync3BoxAttempted: true,
    proofSync3BoxTaskId: created.data.id,
    proofSync3BoxStatus: created.data.status,
    proofSync3BoxCreateSaved: true,
    proofSync3BoxCreateHttp: created.data.record.httpStatus,
    proofSync3BoxWarnings: created.data.record.warnings,
    proofSync3BoxErrorCode: created.data.record.errorCode,
    proofSync3BoxProviderError: created.data.record.error,
    proofSync3BoxOutputDuration: created.data.record.outputDuration,
    proofSync3BoxMouthVerified: false,
    proofSync3BoxHc: 0,
    proofSync3BoxProviderUsd: 0,
    proofSync3BoxError: undefined,
  };
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next), account: account.data };
}

export async function advanceSync3BoxProof(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.proofSync3BoxTaskId) return { ok: false as const, status: 404, code: "SYNC3_NOT_STARTED" };
  if (job.proofSync3BoxUrl || job.proofSync3BoxStatus === "REJECTED" || job.proofSync3BoxStatus === "FAILED") {
    return { ok: true as const, already: true, job: publicJob(job) };
  }
  const read = await readSyncGeneration(job.proofSync3BoxTaskId);
  if (!read.ok) {
    const next: DirectedDialogueJob = { ...job, proofSync3BoxError: read.code };
    await saveJob(input.projectId, next);
    return { ok: false as const, status: 502, code: read.code, job: publicJob(next) };
  }
  if (read.data.status !== "COMPLETED" && read.data.status !== "FAILED" && read.data.status !== "REJECTED" && read.data.status !== "NO_OP") {
    const next: DirectedDialogueJob = { ...job, proofSync3BoxStatus: read.data.status };
    await saveJob(input.projectId, next);
    return { ok: true as const, pending: true, job: publicJob(next) };
  }
  if (read.data.status !== "COMPLETED" || !read.data.outputUrl) {
    const account = await readSyncAccount();
    const next: DirectedDialogueJob = {
      ...job,
      proofSync3BoxStatus: read.data.status,
      proofSync3BoxError: read.data.errorCode ?? read.data.status,
      proofSync3BoxHc: 0,
      proofSync3BoxProviderUsd: 0,
      ...(account.ok ? { proofSync3AccountAfter: account.data } : {}),
    };
    await saveJob(input.projectId, next);
    return { ok: true as const, job: publicJob(next) };
  }
  const video = await downloadStudioMedia(read.data.outputUrl);
  if (!video.ok) return { ok: false as const, status: 502, code: "SYNC3_OUTPUT_UNREADABLE" };
  const stored = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-sync3-box-lipsync.mp4`,
    body: Buffer.from(await video.arrayBuffer()),
    contentType: "video/mp4",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-sync3-box-lipsync", provider: "sync" },
  });
  const account = await readSyncAccount();
  const next: DirectedDialogueJob = {
    ...job,
    proofSync3BoxUrl: stored.url,
    proofSync3BoxStatus: "COMPLETED",
    proofSync3BoxErrorCode: read.data.record.errorCode,
    proofSync3BoxProviderError: read.data.record.error,
    proofSync3BoxWarnings: read.data.record.warnings,
    proofSync3BoxOutputDuration: read.data.record.outputDuration,
    proofSync3BoxMouthVerified: false,
    proofSync3BoxError: read.data.record.errorCode ?? undefined,
    proofSync3BoxHc: 0,
    proofSync3BoxProviderUsd: 0,
    ...(account.ok ? { proofSync3AccountAfter: account.data } : {}),
  };
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next), account: account.ok ? account.data : null };
}

/**
 * Reads the existing sync-3 job and stores the mouth comparison.
 * Does not create a generation and does not debit HC.
 */
export async function reviewSync3BoxProof(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job) return { ok: false as const, status: 404, code: "PROJECT_NOT_FOUND" };
  let next: DirectedDialogueJob = { ...job, proofSync3BoxMouthVerified: false, proofSync3BoxCreateSaved: job.proofSync3BoxCreateSaved === true };
  if (job.proofSync3BoxTaskId) {
    const read = await readSyncGeneration(job.proofSync3BoxTaskId);
    if (!read.ok) return { ok: false as const, status: 502, code: read.code, job: publicJob(job) };
    next = {
      ...next,
      proofSync3BoxStatus: read.data.status,
      proofSync3BoxErrorCode: read.data.record.errorCode,
      proofSync3BoxProviderError: read.data.record.error,
      proofSync3BoxWarnings: read.data.record.warnings,
      proofSync3BoxOutputDuration: read.data.record.outputDuration,
      proofSync3BoxMouthVerified: false,
    };
  }
  if (!next.proofSync3MouthCompareUrl) {
    const stored = await persistQuotaCheckedBlob(input.user.id, {
      pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-sync3-mouth-compare.mp4`,
      body: await readFile(path.join(process.cwd(), "src/server/lipsync/fixtures/cheff-mouth-compare.mp4")),
      contentType: "video/mp4",
      allowOverwrite: true,
      context: { projectId: input.projectId, uploadTarget: "trial-sync3-mouth-compare", provider: "ffmpeg" },
    });
    next = { ...next, proofSync3MouthCompareUrl: stored.url };
  }
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

/** Stores a customer correction. Does not start a generation. */
export async function correctCheffSpeakerFace(input: { user: SessionUser; projectId: string; point: [number, number] }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  const boxes = acceptedFaceBoxes(job?.speakerFace?.boxes);
  if (!handoff || !job || !boxes) return { ok: false as const, status: 404, code: "SPEAKER_FACE_REQUIRED" };
  if (job.proofSync3BoxAttempted) return { ok: false as const, status: 409, code: "SPEAKER_FACE_LOCKED" };
  const shifted = shiftFaceTrack(boxes, input.point, CHEFF_FACE_WIDTH, CHEFF_FACE_HEIGHT);
  if (!shifted) return { ok: false as const, status: 409, code: "SPEAKER_FACE_OUTSIDE" };
  const next: DirectedDialogueJob = { ...job, speakerFace: cheffFaceLink(shifted, "corrected") };
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

/** One kept mouth still. image_edit has no central HC price, so this uses the existing still price. */
export async function chargeCheffMouth(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.proofCheffMouthUrl) return { ok: false as const, status: 404, code: "MOUTH_REQUIRED" };
  if (job.proofCheffMouthHc != null) return { ok: true as const, already: true, job: publicJob(job) };
  const gated = await withStudioCreditGate({
    user: input.user,
    actionType: "image_generation",
    projectId: input.projectId,
    confirmed: true,
    overrideCredits: COMEDY_STILL_HC,
    relatedJobId: `${input.projectId}:cheff-mouth`,
    storage: { kind: "none" },
    execute: async () => ({ ok: true as const }),
    buildCostEvent: () => ({
      provider: "openai",
      costActionType: COST_ACTION.OPENAI_SCENE_IMAGE,
      unitType: COST_UNIT.REQUEST,
      unitsUsed: 1,
      unitCostUsd: COMEDY_STILL_PROVIDER_USD,
      userId: input.user.id,
      projectId: input.projectId,
      relatedJobId: `${input.projectId}:cheff-mouth`,
      isEstimated: true,
      estimateReason: "registry_0.04_usd_invoice_missing",
      metadataJson: {
        invoicedUsd: null,
        test: "comedy_cheff_mouth_close",
        separateFromProductionQuote: true,
        imageEditBlocked: "no_central_hc_price",
        catalogHc: COMEDY_STILL_HC,
      },
    }),
  });
  const next: DirectedDialogueJob = {
    ...job,
    proofCheffMouthHc: "blocked" in gated ? null : gated.estimatedCredits ?? COMEDY_STILL_HC,
  };
  await saveJob(input.projectId, next);
  if ("blocked" in gated) return { ok: false as const, status: gated.blocked.status, code: "MOUTH_CHARGE_BLOCKED", job: publicJob(next) };
  return { ok: true as const, job: publicJob(next) };
}

export async function generateDialogueSfx(input: { user: SessionUser; projectId: string }) {
  const handoff = await readOwned(input.user.id, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job) return { ok: false as const, status: 404, code: "PROJECT_NOT_FOUND" };
  const next: DirectedDialogueJob = { ...job, sfx: { ...job.sfx } };
  for (const kind of ["rustle", "garden"] as const) {
    if (next.sfx?.[kind]?.url) continue;
    const gated = await withStudioCreditGate({
      user: input.user,
      actionType: "sfx_generation",
      projectId: input.projectId,
      confirmed: true,
      overrideCredits: SFX_HC,
      storage: { kind: "none" },
      execute: () => generateElevenLabsSfx(SFX_PROMPTS[kind]),
      isFailure: (result) => result.provider === "mock" || result.audioBuffer.length < 100,
      buildCostEvent: (result) => ({
        provider: "elevenlabs",
        costActionType: COST_ACTION.ELEVENLABS_SFX,
        unitType: COST_UNIT.REQUEST,
        unitsUsed: 1,
        unitCostUsd: 0.04,
        userId: input.user.id,
        projectId: input.projectId,
        status: result.provider === "mock" ? "failed" : "completed",
        isEstimated: true,
        estimateReason: "registry_0.04_usd_invoice_missing",
        metadataJson: { invoicedUsd: null, test: "comedy_dialogue_sfx", kind, providerAssetId: result.providerAssetId },
      }),
    });
    if ("blocked" in gated) return { ok: false as const, status: gated.blocked.status, code: "SFX_CHARGE_BLOCKED" };
    const stored = await persistQuotaCheckedBlob(input.user.id, {
      pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-dialogue-sfx-${kind}.mp3`,
      body: gated.result.audioBuffer,
      contentType: "audio/mpeg",
      allowOverwrite: true,
      context: { projectId: input.projectId, uploadTarget: `trial-dialogue-sfx-${kind}`, provider: "elevenlabs" },
    });
    next.sfx = { ...next.sfx, [kind]: { url: stored.url, hc: gated.estimatedCredits ?? SFX_HC } };
  }
  await saveJob(input.projectId, next);
  return { ok: true as const, job: publicJob(next) };
}

type FaceSlot = "proof" | "handoff";

/**
 * Video frame, then a PNG crop. Does not call a lipsync provider.
 * The handoff slot is a separate check and does not replace the frames already sent.
 */
export async function extractDialogueFaceFrames(input: {
  userId: string;
  projectId: string;
  slot: FaceSlot;
}) {
  const handoff = await readOwned(input.userId, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job?.proofSlices?.rasta || !job.proofSlices.cheff) {
    return { ok: false as const, status: 409, code: "SLICE_REQUIRED", viduCalled: false as const };
  }
  const existing = input.slot === "handoff" ? job.proofFaceHandoff : job.proofFace;
  if (existing?.rasta && existing.cheff) {
    return { ok: true as const, already: true, viduCalled: false as const, faces: null, job: publicJob(job) };
  }
  const next: DirectedDialogueJob = {
    ...job,
    proofFace: { ...job.proofFace },
    proofFaceHandoff: { ...job.proofFaceHandoff },
  };
  const faces: Record<SpeakerId, { width: number; height: number; png: true }> = {
    rasta: { width: 0, height: 0, png: true },
    cheff: { width: 0, height: 0, png: true },
  };
  for (const speaker of ["rasta", "cheff"] as const) {
    const current = input.slot === "handoff" ? next.proofFaceHandoff?.[speaker] : next.proofFace?.[speaker];
    if (current) continue;
    const frame = await faceStill(input.userId, input.projectId, speaker, next.proofSlices?.[speaker], input.slot);
    if (!frame) {
      return { ok: false as const, status: 409, code: "FACE_FRAME_REQUIRED", speaker, viduCalled: false as const };
    }
    faces[speaker] = { width: frame.width, height: frame.height, png: true };
    if (input.slot === "handoff") {
      next.proofFaceHandoff = { ...next.proofFaceHandoff, [speaker]: frame.url };
      next.proofFaceHandoffBy = "video-worker";
    } else {
      next.proofFace = { ...next.proofFace, [speaker]: frame.url };
    }
  }
  await saveJob(input.projectId, next);
  return { ok: true as const, already: false, viduCalled: false as const, faces, job: publicJob(next) };
}

async function downloadTo(url: string, dest: string): Promise<void> {
  const response = await downloadStudioMedia(url);
  if (!response.ok) throw new Error("MEDIA_UNREADABLE");
  await writeFile(dest, Buffer.from(await response.arrayBuffer()));
}

/** Trim the stored proof with ffmpeg. No new voice, motion, lipsync, or sound request. */
export async function buildProofCompactPlayback(input: { userId: string; projectId: string }) {
  const handoff = await readOwned(input.userId, input.projectId);
  const job = handoff?.directedDialogue;
  if (!handoff || !job) return { ok: false as const, status: 404, code: "PROJECT_NOT_FOUND", viduCalled: false as const };
  if (job.proofCompactUrl) {
    return { ok: true as const, already: true, viduCalled: false as const, job: publicJob(job) };
  }
  const rastaAudio = handoff.performanceTrials?.[`${SPEAKERS.rasta.lineId}-${SPEAKERS.rasta.modelId}`]?.audioUrl;
  const cheffAudio = job.pronunciationUrl;
  const rustle = job.sfx?.rustle?.url;
  const garden = job.sfx?.garden?.url;
  if (!job.proofPlaybackUrl || !rastaAudio || !cheffAudio || !rustle || !garden) {
    return { ok: false as const, status: 409, code: "PROOF_MEDIA_REQUIRED", viduCalled: false as const };
  }
  const timing = proofCompactTiming();
  const dir = await mkdtemp(path.join(tmpdir(), "hc-compact-"));
  try {
    const videoPath = path.join(dir, "proof.mp4");
    const rastaPath = path.join(dir, "rasta.mp3");
    const cheffPath = path.join(dir, "cheff.mp3");
    const rustlePath = path.join(dir, "rustle.mp3");
    const gardenPath = path.join(dir, "garden.mp3");
    const outPath = path.join(dir, "compact.mp4");
    await downloadTo(job.proofPlaybackUrl, videoPath);
    await downloadTo(rastaAudio, rastaPath);
    await downloadTo(cheffAudio, cheffPath);
    await downloadTo(rustle, rustlePath);
    await downloadTo(garden, gardenPath);
    const cut = PROOF_COMPACT_CUT;
    const ffmpeg = await requireFfmpegPath();
    const cheffDelay = String(Math.round(timing.cheffAt * 1000));
    const gardenAfter = String(Math.round(timing.punchTo * 1000));
    const encoded = await runFfmpegCapture(
      ffmpeg,
      [
        "-y",
        "-i", videoPath,
        "-i", rastaPath,
        "-i", cheffPath,
        "-i", rustlePath,
        "-i", gardenPath,
        "-filter_complex",
        `[0:v]trim=start=0:end=${cut.rastaEnd},setpts=PTS-STARTPTS[v0];` +
          `[0:v]trim=start=${cut.reactionFrom}:end=${cut.reactionTo},setpts=PTS-STARTPTS[v1];` +
          `[0:v]trim=start=${cut.cheffFrom}:end=${cut.sourceEnd},setpts=PTS-STARTPTS[v2];` +
          `[v0][v1][v2]concat=n=3:v=1:a=0[v];` +
          `[1:a]aformat=sample_rates=44100:channel_layouts=stereo,apad=whole_dur=6[r];` +
          `[2:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay=${cheffDelay}|${cheffDelay},apad=whole_dur=6[c];` +
          `[3:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=4.5,adelay=500|500,apad=whole_dur=6[s];` +
          `[4:a]asplit=3[g1][g2][g3];` +
          `[g1]atrim=0:${cut.rastaEnd},asetpts=PTS-STARTPTS,volume=0.85[ga];` +
          `[g2]atrim=${cut.cheffFrom}:${(cut.cheffFrom + cut.punchGapStart).toFixed(3)},asetpts=PTS-STARTPTS,volume=0.85,adelay=${cheffDelay}|${cheffDelay}[gb];` +
          `[g3]atrim=${(cut.cheffFrom + cut.punchGapEnd).toFixed(3)}:${cut.sourceEnd},asetpts=PTS-STARTPTS,volume=0.85,adelay=${gardenAfter}|${gardenAfter}[gc];` +
          `[r][c][s][ga][gb][gc]amix=inputs=6:duration=longest:dropout_transition=0:normalize=0[a]`,
        "-map", "[v]",
        "-map", "[a]",
        "-t", String(timing.durationSeconds),
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-c:a", "aac",
        "-b:a", "160k",
        outPath,
      ],
      { timeoutMs: 120_000 },
    );
    if (encoded.code !== 0) {
      return { ok: false as const, status: 500, code: "COMPACT_MONTAGE_FAILED", viduCalled: false as const };
    }
    const body = await readFile(outPath);
    const stored = await persistQuotaCheckedBlob(input.userId, {
      pathname: `studio/${input.userId}/comedy/${input.projectId}/trial-dialogue-proof-compact.mp4`,
      body,
      contentType: "video/mp4",
      allowOverwrite: true,
      context: { projectId: input.projectId, uploadTarget: "trial-dialogue-proof-compact", provider: "ffmpeg" },
    });
    const next: DirectedDialogueJob = {
      ...job,
      proofCompactUrl: stored.url,
      proofCompactPauseSeconds: timing.pauseSeconds,
      proofCompactDurationSeconds: timing.durationSeconds,
    };
    await saveJob(input.projectId, next);
    return { ok: true as const, already: false, viduCalled: false as const, job: publicJob(next) };
  } catch (error) {
    const code = error instanceof Error && error.message === "MEDIA_UNREADABLE" ? "MEDIA_UNREADABLE" : "COMPACT_MONTAGE_FAILED";
    return { ok: false as const, status: 500, code, viduCalled: false as const };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
