/**
 * Shared garden reaction for the directed comedy.
 * This is the customer production path. It does not lip-sync a two-person shot.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { directedDialoguePreview } from "@/lib/studio-directed-comedy";
import { COMEDY_STILL_HC, COMEDY_STILL_PROVIDER_USD } from "@/lib/studio-comedy-sources";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";
import { renderComedyDialoguePlate } from "@/server/studio/comedy-plate-sources";
import { withStudioCreditGate } from "@/server/studio-account/with-studio-credit-gate";
import { persistQuotaCheckedBlob } from "@/server/studio-account/studio-storage-enforcement";
import {
  assertViduApiKeyPresent,
  assertViduRealCallsEnabled,
  viduBaseUrl,
} from "@/server/video-providers/vidu-config";
import { COST_ACTION, COST_UNIT, UNIT_COST_USD } from "@/server/provider-cost/cost-event-types";
import type { SessionUser } from "@/server/auth/session";

const MOTION_HC = STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo;

const MOTION_PROMPT =
  "The same two characters stay in the garden. Rasta takes a short step toward CHEFF and lifts the cannabis flower tops in his hand so CHEFF can see them. CHEFF looks at the tops, raises his eyebrows, and makes one short warning wag with his open hand. Rasta looks at CHEFF and tilts his head, confused. Legs and arms move. No camera zoom. No text. Keep both faces, clothing, and the garden.";

export type DirectedDialogueJob = {
  status: "plate" | "motion_running" | "motion_ready" | "failed";
  plateUrl?: string;
  plateModel?: string;
  plateHc?: number;
  motionTaskId?: string;
  motionUrl?: string;
  motionCredits?: number | null;
  motionHc?: number | null;
  error?: string;
  createdAt: string;
};

type Handoff = {
  directedDialogue?: DirectedDialogueJob;
  generativeComedy?: { plates?: { garden?: string } };
};

function publicJob(job: DirectedDialogueJob) {
  return {
    status: job.status,
    plateReady: Boolean(job.plateUrl),
    motionReady: Boolean(job.motionUrl),
    plateHc: job.plateHc ?? null,
    motionHc: job.motionHc ?? null,
    motionTaskId: job.motionTaskId ?? null,
    motionCredits: job.motionCredits ?? null,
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
  kind: "plate" | "motion";
}): Promise<string | null> {
  const handoff = await readOwned(input.userId, input.projectId);
  if (!handoff?.directedDialogue) return null;
  return input.kind === "plate"
    ? handoff.directedDialogue.plateUrl ?? null
    : handoff.directedDialogue.motionUrl ?? null;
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
    duration: 6,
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
