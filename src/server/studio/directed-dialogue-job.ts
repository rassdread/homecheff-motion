/**
 * Shared speaking scene for the directed comedy.
 * Vidu lip-sync drives one face at a time on a moving video.
 * Sonic is not used.
 */

import sharp from "sharp";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { CHEFF_CHARACTER_ID, RASTA_CHARACTER_ID } from "@/lib/studio-approved-character-voices";
import { directedDialoguePreview } from "@/lib/studio-directed-comedy";
import { COMEDY_STILL_HC, COMEDY_STILL_PROVIDER_USD } from "@/lib/studio-comedy-sources";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";
import { renderComedyDialoguePlate, renderRestoredDialoguePlate } from "@/server/studio/comedy-plate-sources";
import { withStudioCreditGate } from "@/server/studio-account/with-studio-credit-gate";
import { generateElevenLabsSfx } from "@/lib/elevenlabs-music-sfx";
import { persistQuotaCheckedBlob } from "@/server/studio-account/studio-storage-enforcement";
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

const MOTION_PROMPT =
  "The same two characters stay together in the garden and both faces stay large and toward the camera. Rasta looks at CHEFF, lifts the cannabis flower tops in his hand, and moves his mouth as if asking a short question. CHEFF watches him and does not speak yet. Then CHEFF looks at Rasta, raises his eyebrows, and makes one short warning wag with his open hand while Rasta listens and reacts. Legs and arms move. No camera zoom. No text. Keep both faces, clothing, and the garden.";

export type DirectedSpeakerPass = {
  taskId?: string;
  credits?: number | null;
  url?: string;
  hc?: number | null;
  error?: string;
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
  const video = await fetch(url);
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

async function faceStill(ownerId: string, projectId: string, speaker: SpeakerId, sliceUrl: string | undefined): Promise<string | null> {
  if (!sliceUrl) return null;
  try {
  const response = await fetch(sliceUrl);
  if (!response.ok) return null;
  const source = Buffer.from(await response.arrayBuffer());
  const meta = await sharp(source).metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  if (width < 200 || height < 200) return null;
  const left = speaker === "cheff" ? Math.round(width * 0.5) : Math.round(width * 0.06);
  const top = Math.round(height * 0.02);
  const cropWidth = Math.min(width - left, Math.round(width * 0.42));
  const cropHeight = Math.min(height - top, Math.round(height * 0.36));
  const png = await sharp(source).extract({ left, top, width: cropWidth, height: cropHeight }).png().toBuffer();
  const stored = await persistQuotaCheckedBlob(ownerId, {
    pathname: `studio/${ownerId}/comedy/${projectId}/trial-dialogue-face-${speaker}.png`,
    body: png,
    contentType: "image/png",
    allowOverwrite: true,
    context: { projectId, uploadTarget: `trial-dialogue-face-${speaker}`, provider: "vidu" },
  });
  return stored.url;
  } catch {
    return null;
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
    const portrait = await referenceUrl(input.user.id, SPEAKERS[speaker].characterId);
    const ref = speaker === "cheff"
      ? (await faceStill(input.user.id, input.projectId, speaker, slice)) ?? portrait
      : portrait;
    if (!slice || !audio || !ref) {
      missing = !slice ? "SLICE_REQUIRED" : !audio ? "TRIAL_AUDIO_REQUIRED" : "REF_PHOTO_REQUIRED";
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
    const video = await fetch(url);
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
