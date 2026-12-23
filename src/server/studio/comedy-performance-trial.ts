/**
 * Owner-only comparison for two approved Dutch lines.
 * The customer comedy path still refuses every model except multilingual v2.
 */
import sharp from "sharp";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  DUTCH_COMEDY_LINES,
} from "@/lib/studio-generative-chat";
import { approvedVoiceForCharacter } from "@/lib/studio-approved-character-voices";
import { quoteLockedSpeechCharge } from "@/lib/elevenlabs-audio-pricing";
import { COMEDY_STILL_HC, COMEDY_STILL_PROVIDER_USD } from "@/lib/studio-comedy-sources";
import { renderCheffWarningPose } from "@/server/studio/comedy-plate-sources";
import { ELEVENLABS_MULTILINGUAL_V2_PER_CHAR_USD } from "@/lib/studio-cost-estimates";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";
import { buildVoiceRequest } from "@/lib/elevenlabs-voice";
import { resolveVoiceModelRoute } from "@/lib/studio-voice-model-route";
import { getVoiceProfilePreset } from "@/lib/studio-voice-profiles";
import { withStudioCreditGate } from "@/server/studio-account/with-studio-credit-gate";
import { persistQuotaCheckedBlob } from "@/server/studio-account/studio-storage-enforcement";
import { downloadStudioMedia } from "@/lib/vercel-blob-config";
import { uploadStoryboardVoiceAudio } from "@/server/studio/studio-voice-blob";
import {
  assertViduApiKeyPresent,
  assertViduRealCallsEnabled,
  viduBaseUrl,
} from "@/server/video-providers/vidu-config";
import { COST_ACTION, COST_UNIT, UNIT_COST_USD } from "@/server/provider-cost/cost-event-types";
import type { SessionUser } from "@/server/auth/session";

const TRIAL_LINES = ["cheff-punchline", "rasta-grown"] as const;
const TRIAL_MODELS = ["eleven_v3", "eleven_v4"] as const;
const MOTION_HC = STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo;
const LIPSYNC_HC = STUDIO_NL_HC_ACTION_TARGETS.lipsync_talking_avatar;

export type TrialLineId = (typeof TRIAL_LINES)[number];
export type TrialModelId = (typeof TRIAL_MODELS)[number];

export type PerformanceTrial = {
  id: string;
  lineId: TrialLineId;
  modelId: TrialModelId;
  speaker: string;
  spokenText: string;
  requestText: string;
  requestId: string | null;
  historyId: string | null;
  audioUrl: string;
  durationSeconds: number;
  hc: number;
  measuredCharacters: number | null;
  estimatedUsd: number;
  invoicedUsd: null;
  status: "ready";
  createdAt: string;
  proof?: PerformanceProof;
};

export type PerformanceProof = {
  status: "running" | "failed" | "ready";
  motionTaskId?: string;
  motionCredits?: number | null;
  motionUrl?: string;
  motionHc?: number;
  lipsyncTaskId?: string;
  lipsyncCredits?: number | null;
  lipsyncHc?: number;
  proofUrl?: string;
  durationSeconds?: number | null;
  error?: string;
  retries: number;
};

export type PerformanceComparison = {
  url: string;
  createdAt: string;
};

export type PerformancePose = {
  url: string;
  model: string;
  hc: number;
  reason: string;
  estimatedUsd: number;
  invoicedUsd: null;
  createdAt: string;
};

export type PronunciationChoice = {
  lineId: TrialLineId;
  modelId: TrialModelId;
  spokenText: string;
  replaces: string;
  audibleSpelling: string;
};

export type PronunciationTake = {
  spokenText: string;
  requestText: string;
  audioUrl: string;
  durationSeconds: number;
  hc: number;
  previousTrialId: string;
  createdAt: string;
};

type Handoff = {
  generativeComedy?: { plates?: { garden?: string; cheff?: string } };
  performanceTrials?: Record<string, PerformanceTrial>;
  performanceComparisons?: Partial<Record<"cheff" | "rasta", PerformanceComparison>>;
  performancePose?: PerformancePose;
  pronunciationChoice?: PronunciationChoice;
  pronunciationTake?: PronunciationTake;
  directedDialogue?: Record<string, unknown>;
};

const PUNCHLINE_PRONUNCIATION = { replaces: "blowen", audibleSpelling: "blown" } as const;

const POSE_REASON =
  "De duim omhoog leest als instemming, terwijl de zin een waarschuwing is. De vorige clip hield die hand de volle 3,04 s vast, ook na het geluid. Dat ene resultaat bewijst niet dat de hand nooit kan bewegen. Deze pose houdt dezelfde CHEFF, tuin, muts en schort, met een open hand die kan zwaaien.";

export function trialIdFor(lineId: string, modelId: string): string {
  return `${lineId}-${modelId}`;
}

export function isTrialLine(value: string): value is TrialLineId {
  return (TRIAL_LINES as readonly string[]).includes(value);
}

export function isTrialModel(value: string): value is TrialModelId {
  return (TRIAL_MODELS as readonly string[]).includes(value);
}

/** Same resolver and request builder as ordinary production. Spoken words stay the approved line. */
export function trialSpeechRequest(
  lineId: TrialLineId,
  modelId: TrialModelId,
  pronunciations?: Array<{ spoken: string; audible: string }>,
): {
  spokenText: string;
  requestText: string;
  voiceId: string;
  speaker: string;
  modelId: string;
  voiceSettings: { stability?: number; similarity_boost?: number; style?: number; use_speaker_boost?: boolean };
} {
  const line = DUTCH_COMEDY_LINES.find((item) => item.id === lineId);
  const voice = line ? approvedVoiceForCharacter(line.characterId) : null;
  if (!line || !voice) throw new Error("TRIAL_LINE_MISSING");
  const route = resolveVoiceModelRoute({
    requestedModelId: modelId,
    characterId: line.characterId,
    voiceId: voice.voiceId,
    voiceLocked: true,
    textLength: line.text.length,
    language: "nl",
    production: "expressive_dialogue",
  });
  if (!route.ok || route.modelId !== modelId || !route.voiceId) throw new Error("TRIAL_MODEL_ROUTE");
  const preset = getVoiceProfilePreset("warm_narrator");
  const request = buildVoiceRequest({
    script: line.text,
    voiceProfile: preset.id,
    voiceLanguage: "nl",
    narrationMode: "conversational",
    preset,
    modelId: route.modelId,
    pronunciations,
  });
  return {
    spokenText: line.text,
    requestText: request.text,
    voiceId: route.voiceId,
    speaker: line.speaker,
    modelId: request.model_id,
    voiceSettings: request.voice_settings,
  };
}

async function readHandoff(projectId: string): Promise<Handoff> {
  const project = await prisma.animationProject.findUnique({
    where: { id: projectId },
    select: { studioHandoffJson: true, ownerId: true },
  });
  if (!project) return {};
  const value = project.studioHandoffJson;
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Handoff;
}

async function writeTrial(projectId: string, trial: PerformanceTrial): Promise<void> {
  const project = await prisma.animationProject.findUnique({
    where: { id: projectId },
    select: { studioHandoffJson: true },
  });
  const current = (project?.studioHandoffJson && typeof project.studioHandoffJson === "object" && !Array.isArray(project.studioHandoffJson)
    ? project.studioHandoffJson
    : {}) as Handoff;
  const next: Handoff = {
    ...current,
    performanceTrials: { ...(current.performanceTrials ?? {}), [trial.id]: trial },
  };
  await prisma.animationProject.update({
    where: { id: projectId },
    data: { studioHandoffJson: next as Prisma.InputJsonValue },
  });
}

async function ownedProject(userId: string, projectId: string) {
  return prisma.animationProject.findFirst({
    where: { id: projectId, ownerId: userId },
    select: { id: true, ownerId: true, studioHandoffJson: true },
  });
}

async function subscriptionCharacters(): Promise<number | null> {
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) return null;
  const res = await fetch("https://api.elevenlabs.io/v1/user/subscription", {
    headers: { "xi-api-key": key },
  });
  if (!res.ok) return null;
  const body = (await res.json()) as { character_count?: number };
  return typeof body.character_count === "number" ? body.character_count : null;
}

export async function createVoiceTrial(input: {
  user: SessionUser;
  projectId: string;
  lineId: string;
  modelId: string;
}): Promise<
  | { ok: true; trial: PerformanceTrial }
  | { ok: false; status: number; code: string; message: string }
> {
  if (!isTrialLine(input.lineId) || !isTrialModel(input.modelId)) {
    return { ok: false, status: 400, code: "TRIAL_NOT_ALLOWED", message: "This trial only covers the two approved lines on v3 or v4." };
  }
  const project = await ownedProject(input.user.id, input.projectId);
  if (!project) return { ok: false, status: 404, code: "PROJECT_NOT_FOUND", message: "Project not found." };
  const speech = trialSpeechRequest(input.lineId, input.modelId);
  const quote = quoteLockedSpeechCharge({
    characterCount: speech.requestText.length,
    modelId: input.modelId,
    variants: 1,
  });
  if (quote.chargeHc == null) {
    return { ok: false, status: 422, code: "PRICE_DECISION_REQUIRED", message: "The locked voice price does not cover this line." };
  }
  const before = await subscriptionCharacters();
  const gated = await withStudioCreditGate({
    user: input.user,
    actionType: "voice_generation",
    projectId: input.projectId,
    confirmed: true,
    overrideCredits: quote.chargeHc,
    storage: { kind: "none" },
    execute: async () => {
      const key = process.env.ELEVENLABS_API_KEY?.trim();
      if (!key) throw new Error("ELEVENLABS_API_KEY missing");
      const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(speech.voiceId)}`, {
        method: "POST",
        headers: {
          "xi-api-key": key,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: speech.requestText,
          model_id: speech.modelId,
          voice_settings: speech.voiceSettings,
          language_code: "nl",
        }),
      });
      const requestId = res.headers.get("request-id");
      const historyId = res.headers.get("history-item-id");
      if (!res.ok) {
        const detail = (await res.text()).slice(0, 180);
        throw new Error(`TTS_${res.status}:${detail}`);
      }
      const audio = Buffer.from(await res.arrayBuffer());
      const stored = await uploadStoryboardVoiceAudio({
        ownerId: input.user.id,
        storyboardId: input.projectId,
        language: "nl",
        voiceAssetId: `trial-${input.lineId}-${input.modelId}`,
        audioBuffer: audio,
        contentType: "audio/mpeg",
      });
      const kbps = 128;
      const durationSeconds = Math.max(0.5, audio.length / ((kbps * 1000) / 8));
      return { requestId, historyId, audioUrl: stored.audioUrl, durationSeconds };
    },
    buildCostEvent: (result) => ({
      provider: "elevenlabs",
      costActionType: COST_ACTION.ELEVENLABS_TTS,
      unitType: COST_UNIT.REQUEST,
      unitsUsed: 1,
      unitCostUsd: Math.round(speech.requestText.length * ELEVENLABS_MULTILINGUAL_V2_PER_CHAR_USD * 10000) / 10000,
      userId: input.user.id,
      projectId: input.projectId,
      relatedJobId: result.requestId,
      isEstimated: true,
      estimateReason: "list_rate_0.08_usd_per_1000_chars_invoice_missing",
      metadataJson: {
        model: input.modelId,
        speaker: speech.speaker,
        characterCount: speech.requestText.length,
        historyItemId: result.historyId,
        invoicedUsd: null,
        test: "comedy_voice_trial",
      },
    }),
  });
  if ("blocked" in gated) {
    const body = (await gated.blocked.json().catch(() => ({}))) as { code?: string; error?: string };
    return { ok: false, status: gated.blocked.status, code: body.code ?? "CREDIT_BLOCKED", message: body.error ?? "Credit gate blocked the trial." };
  }
  const after = await subscriptionCharacters();
  const trial: PerformanceTrial = {
    id: trialIdFor(input.lineId, input.modelId),
    lineId: input.lineId,
    modelId: input.modelId,
    speaker: speech.speaker,
    spokenText: speech.spokenText,
    requestText: speech.requestText,
    requestId: gated.result.requestId,
    historyId: gated.result.historyId,
    audioUrl: gated.result.audioUrl,
    durationSeconds: Math.round(gated.result.durationSeconds * 1000) / 1000,
    hc: gated.estimatedCredits ?? quote.chargeHc,
    measuredCharacters: before != null && after != null ? after - before : null,
    estimatedUsd: Math.round(speech.requestText.length * ELEVENLABS_MULTILINGUAL_V2_PER_CHAR_USD * 10000) / 10000,
    invoicedUsd: null,
    status: "ready",
    createdAt: new Date().toISOString(),
  };
  await writeTrial(input.projectId, trial);
  return { ok: true, trial };
}

export async function readPerformanceTrial(input: {
  userId: string;
  projectId: string;
  trialId: string;
}): Promise<PerformanceTrial | null> {
  const project = await ownedProject(input.userId, input.projectId);
  if (!project) return null;
  const handoff = await readHandoff(input.projectId);
  return handoff.performanceTrials?.[input.trialId] ?? null;
}

function frameToVertical(source: Buffer, width: number, height: number): Promise<Buffer> {
  const targetWidth = Math.round(height * 9 / 16);
  if (targetWidth >= width) return sharp(source).png().toBuffer();
  const left = Math.max(0, Math.round((width - targetWidth) / 2));
  return sharp(source).extract({ left, top: 0, width: targetWidth, height }).png().toBuffer();
}

async function viduJson(method: string, path: string, body?: unknown): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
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

function viduCredits(json: Record<string, unknown>): number | null {
  return typeof json.credits === "number" ? json.credits : null;
}

function creationUrl(json: Record<string, unknown>): string | null {
  const creations = json.creations;
  if (!Array.isArray(creations) || !creations[0] || typeof creations[0] !== "object") return null;
  const url = (creations[0] as { url?: string }).url;
  return typeof url === "string" && url.startsWith("http") ? url : null;
}

export async function startActingProof(input: {
  user: SessionUser;
  projectId: string;
  trialId: string;
}): Promise<{ ok: true; proof: PerformanceProof } | { ok: false; status: number; code: string; message: string }> {
  const trial = await readPerformanceTrial({ userId: input.user.id, projectId: input.projectId, trialId: input.trialId });
  if (!trial || trial.lineId !== "cheff-punchline") {
    return { ok: false, status: 404, code: "TRIAL_REQUIRED", message: "The proof uses the stored CHEFF punchline trial." };
  }
  if (trial.proof?.motionTaskId) {
    return { ok: true, proof: trial.proof };
  }
  const handoff = await readHandoff(input.projectId);
  const plates = (handoff.generativeComedy as { plates?: { cheff?: string } } | undefined)?.plates;
  const plateUrl = plates?.cheff;
  if (!plateUrl?.startsWith("http")) {
    return { ok: false, status: 400, code: "PLATE_MISSING", message: "The approved CHEFF plate is missing." };
  }
  const sourceRes = await downloadStudioMedia(plateUrl);
  if (!sourceRes.ok) return { ok: false, status: 502, code: "PLATE_FETCH_FAILED", message: "Could not read the CHEFF plate." };
  const source = Buffer.from(await sourceRes.arrayBuffer());
  const meta = await sharp(source).metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  if (width < 64 || height < 64) return { ok: false, status: 400, code: "PLATE_TOO_SMALL", message: "The CHEFF plate is too small." };
  const framed = await frameToVertical(source, width, height);
  const storedFrame = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-cheff-9x16.png`,
    body: framed,
    contentType: "image/png",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-cheff-9x16", provider: "vidu" },
  });
  const duration = Math.min(8, Math.max(3, Math.round(trial.durationSeconds)));
  const created = await viduJson("POST", "/ent/v2/img2video", {
    model: "viduq4-preview",
    images: [storedFrame.url],
    prompt: "The same chef turns his head toward someone just off camera, raises his eyebrows, and changes the raised hand into a short warning wag. Keep his face, white chef hat, green apron, and the garden recognizable. No text. No camera zoom.",
    is_rec: false,
    duration,
    resolution: "720p",
    audio: false,
  });
  if (!created.ok || typeof created.json.task_id !== "string") {
    const proof: PerformanceProof = {
      status: "failed",
      error: `VIDU_IMG2VIDEO_${created.status}`,
      retries: 0,
      motionCredits: viduCredits(created.json),
    };
    await writeTrial(input.projectId, { ...trial, proof });
    return { ok: false, status: 502, code: "VIDU_IMG2VIDEO_FAILED", message: proof.error ?? "Vidu did not start." };
  }
  const proof: PerformanceProof = {
    status: "running",
    motionTaskId: created.json.task_id,
    motionCredits: viduCredits(created.json),
    retries: 0,
  };
  await writeTrial(input.projectId, { ...trial, proof });
  return { ok: true, proof };
}

async function chargeOnce(input: {
  user: SessionUser;
  projectId: string;
  actionType: "motion_render" | "lipsync_talking_avatar";
  hc: number;
  relatedJobId: string;
  provider: string;
  credits: number | null;
  unitCostUsd: number;
}): Promise<number | null> {
  const gated = await withStudioCreditGate({
    user: input.user,
    actionType: input.actionType,
    projectId: input.projectId,
    confirmed: true,
    overrideCredits: input.hc,
    relatedJobId: input.relatedJobId,
    storage: { kind: "none" },
    execute: async () => ({ ok: true }),
    buildCostEvent: () => ({
      provider: input.provider,
      costActionType: COST_ACTION.VIDU_RENDER,
      unitType: input.credits != null ? COST_UNIT.CREDITS : COST_UNIT.REQUEST,
      unitsUsed: input.credits ?? 1,
      unitCostUsd: input.unitCostUsd,
      userId: input.user.id,
      projectId: input.projectId,
      relatedJobId: input.relatedJobId,
      isEstimated: true,
      estimateReason: input.credits != null ? "provider_reported_credits_invoice_missing" : "invoice_missing",
      metadataJson: { invoicedUsd: null, test: "comedy_acting_proof", measuredCredits: input.credits },
    }),
  });
  if ("blocked" in gated) return null;
  return gated.estimatedCredits ?? input.hc;
}

export async function advanceActingProof(input: {
  user: SessionUser;
  projectId: string;
  trialId: string;
}): Promise<{ ok: true; proof: PerformanceProof } | { ok: false; status: number; code: string; message: string }> {
  const trial = await readPerformanceTrial({ userId: input.user.id, projectId: input.projectId, trialId: input.trialId });
  if (!trial?.proof?.motionTaskId) {
    return { ok: false, status: 404, code: "PROOF_NOT_STARTED", message: "No acting proof is running." };
  }
  const motionTaskId = trial.proof.motionTaskId;
  const proof = { ...trial.proof, retries: trial.proof.retries + 1 };
  if (proof.status === "ready" && proof.proofUrl) return { ok: true, proof };

  if (!proof.motionUrl) {
    const polled = await viduJson("GET", `/ent/v2/tasks/${encodeURIComponent(motionTaskId)}/creations`);
    const state = viduState(polled.json);
    proof.motionCredits = viduCredits(polled.json) ?? proof.motionCredits;
    if (state === "failed" || state === "error") {
      proof.status = "failed";
      proof.error = "VIDU_MOTION_FAILED";
      await writeTrial(input.projectId, { ...trial, proof });
      return { ok: true, proof };
    }
    const url = creationUrl(polled.json);
    if (state === "success" && url) {
      const { downloadStudioMedia } = await import("@/lib/vercel-blob-config");
      const video = await downloadStudioMedia(url);
      const body = Buffer.from(await video.arrayBuffer());
      const stored = await persistQuotaCheckedBlob(input.user.id, {
        pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-cheff-motion.mp4`,
        body,
        contentType: "video/mp4",
        allowOverwrite: true,
        context: { projectId: input.projectId, uploadTarget: "trial-cheff-motion", provider: "vidu" },
      });
      proof.motionUrl = stored.url;
      if (proof.motionHc == null) {
        const hc = await chargeOnce({
          user: input.user,
          projectId: input.projectId,
          actionType: "motion_render",
          hc: MOTION_HC,
          relatedJobId: motionTaskId,
          provider: "vidu",
          credits: proof.motionCredits ?? null,
          unitCostUsd: UNIT_COST_USD.vidu_credit,
        });
        if (hc == null) {
          proof.status = "failed";
          proof.error = "MOTION_CHARGE_FAILED";
          await writeTrial(input.projectId, { ...trial, proof });
          return { ok: true, proof };
        }
        proof.motionHc = hc;
      }
    } else {
      proof.status = "running";
      await writeTrial(input.projectId, { ...trial, proof });
      return { ok: true, proof };
    }
  }

  const motionUrl = proof.motionUrl;
  if (!motionUrl) {
    proof.status = "failed";
    proof.error = "MOTION_URL_MISSING";
    await writeTrial(input.projectId, { ...trial, proof });
    return { ok: true, proof };
  }
  const lipsyncTaskId = proof.lipsyncTaskId;
  if (!lipsyncTaskId) {
    const started = await viduJson("POST", "/ent/v2/lip-sync", {
      video_url: motionUrl,
      audio_url: trial.audioUrl,
    });
    if (!started.ok || typeof started.json.task_id !== "string") {
      proof.status = "failed";
      proof.error = `VIDU_LIPSYNC_${started.status}`;
      proof.lipsyncCredits = viduCredits(started.json);
      await writeTrial(input.projectId, { ...trial, proof });
      return { ok: true, proof };
    }
    proof.lipsyncTaskId = started.json.task_id;
    proof.lipsyncCredits = viduCredits(started.json);
    proof.status = "running";
    await writeTrial(input.projectId, { ...trial, proof });
    return { ok: true, proof };
  }

  const polled = await viduJson("GET", `/ent/v2/tasks/${encodeURIComponent(lipsyncTaskId)}/creations`);
  const state = viduState(polled.json);
  proof.lipsyncCredits = viduCredits(polled.json) ?? proof.lipsyncCredits;
  if (state === "failed" || state === "error") {
    proof.status = "failed";
    proof.error = "VIDU_LIPSYNC_FAILED";
    await writeTrial(input.projectId, { ...trial, proof });
    return { ok: true, proof };
  }
  const url = creationUrl(polled.json);
  if (state !== "success" || !url) {
    proof.status = "running";
    await writeTrial(input.projectId, { ...trial, proof });
    return { ok: true, proof };
  }
  const { downloadStudioMedia } = await import("@/lib/vercel-blob-config");
  const video = await downloadStudioMedia(url);
  const body = Buffer.from(await video.arrayBuffer());
  const stored = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-cheff-proof.mp4`,
    body,
    contentType: "video/mp4",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-cheff-proof", provider: "vidu" },
  });
  proof.proofUrl = stored.url;
  if (proof.lipsyncHc == null) {
    const hc = await chargeOnce({
      user: input.user,
      projectId: input.projectId,
      actionType: "lipsync_talking_avatar",
      hc: LIPSYNC_HC,
      relatedJobId: lipsyncTaskId,
      provider: "vidu",
      credits: proof.lipsyncCredits ?? null,
        unitCostUsd: UNIT_COST_USD.vidu_credit,
    });
    if (hc == null) {
      proof.status = "failed";
      proof.error = "LIPSYNC_CHARGE_FAILED";
      await writeTrial(input.projectId, { ...trial, proof });
      return { ok: true, proof };
    }
    proof.lipsyncHc = hc;
  }
  proof.status = "ready";
  await writeTrial(input.projectId, { ...trial, proof });
  return { ok: true, proof };
}

export async function createPronunciationTake(input: {
  user: SessionUser;
  projectId: string;
}): Promise<
  | { ok: true; already: boolean; spokenText: string; requestText: string; durationSeconds: number; hc: number }
  | { ok: false; status: number; code: string; message: string }
> {
  const project = await ownedProject(input.user.id, input.projectId);
  if (!project) return { ok: false, status: 404, code: "PROJECT_NOT_FOUND", message: "Project not found." };
  const handoff = (project.studioHandoffJson ?? {}) as Handoff;
  const previous = handoff.performanceTrials?.[trialIdFor("cheff-punchline", "eleven_v3")];
  if (!previous?.audioUrl) {
    return { ok: false, status: 409, code: "PREVIOUS_TAKE_REQUIRED", message: "The previous punchline recording is missing." };
  }
  if (handoff.pronunciationTake?.audioUrl) {
    return {
      ok: true,
      already: true,
      spokenText: handoff.pronunciationTake.spokenText,
      requestText: handoff.pronunciationTake.requestText,
      durationSeconds: handoff.pronunciationTake.durationSeconds,
      hc: handoff.pronunciationTake.hc,
    };
  }
  const speech = trialSpeechRequest("cheff-punchline", "eleven_v3", [
    { spoken: PUNCHLINE_PRONUNCIATION.replaces, audible: PUNCHLINE_PRONUNCIATION.audibleSpelling },
  ]);
  if (speech.spokenText.includes("blown") || !speech.requestText.includes("blown")) {
    return { ok: false, status: 500, code: "PRONUNCIATION_SEPARATION", message: "The visible line and the provider spelling were not kept apart." };
  }
  const quote = quoteLockedSpeechCharge({
    characterCount: speech.requestText.length,
    modelId: "eleven_v3",
    variants: 1,
  });
  if (quote.chargeHc == null) {
    return { ok: false, status: 422, code: "PRICE_DECISION_REQUIRED", message: "The locked voice price does not cover this line." };
  }
  const gated = await withStudioCreditGate({
    user: input.user,
    actionType: "voice_generation",
    projectId: input.projectId,
    confirmed: true,
    overrideCredits: quote.chargeHc,
    storage: { kind: "none" },
    execute: async () => {
      const key = process.env.ELEVENLABS_API_KEY?.trim();
      if (!key) throw new Error("ELEVENLABS_API_KEY missing");
      const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(speech.voiceId)}`, {
        method: "POST",
        headers: {
          "xi-api-key": key,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: speech.requestText,
          model_id: speech.modelId,
          voice_settings: speech.voiceSettings,
          language_code: "nl",
        }),
      });
      if (!res.ok) throw new Error(`TTS_${res.status}`);
      const audio = Buffer.from(await res.arrayBuffer());
      const stored = await uploadStoryboardVoiceAudio({
        ownerId: input.user.id,
        storyboardId: input.projectId,
        language: "nl",
        voiceAssetId: "trial-cheff-punchline-eleven_v3-pronunciation",
        audioBuffer: audio,
        contentType: "audio/mpeg",
      });
      return { audioUrl: stored.audioUrl, durationSeconds: Math.max(0.5, audio.length / ((128 * 1000) / 8)) };
    },
    buildCostEvent: () => ({
      provider: "elevenlabs",
      costActionType: COST_ACTION.ELEVENLABS_TTS,
      unitType: COST_UNIT.REQUEST,
      unitsUsed: 1,
      unitCostUsd: Math.round(speech.requestText.length * ELEVENLABS_MULTILINGUAL_V2_PER_CHAR_USD * 10000) / 10000,
      userId: input.user.id,
      projectId: input.projectId,
      isEstimated: true,
      estimateReason: "list_rate_0.08_usd_per_1000_chars_invoice_missing",
      metadataJson: {
        model: "eleven_v3",
        speaker: speech.speaker,
        characterCount: speech.requestText.length,
        invoicedUsd: null,
        test: "comedy_punchline_pronunciation",
        spokenText: speech.spokenText,
      },
    }),
  });
  if ("blocked" in gated) {
    return { ok: false, status: gated.blocked.status, code: "CREDIT_BLOCKED", message: "Credit gate blocked the pronunciation take." };
  }
  const take: PronunciationTake = {
    spokenText: speech.spokenText,
    requestText: speech.requestText,
    audioUrl: gated.result.audioUrl,
    durationSeconds: gated.result.durationSeconds,
    hc: gated.estimatedCredits ?? quote.chargeHc,
    previousTrialId: previous.id,
    createdAt: new Date().toISOString(),
  };
  await patchHandoff(input.projectId, (current) => ({
    ...current,
    pronunciationChoice: {
      lineId: "cheff-punchline",
      modelId: "eleven_v3",
      spokenText: speech.spokenText,
      replaces: PUNCHLINE_PRONUNCIATION.replaces,
      audibleSpelling: PUNCHLINE_PRONUNCIATION.audibleSpelling,
    },
    pronunciationTake: take,
    directedDialogue: {
      ...(current.directedDialogue ?? {}),
      pronunciationUrl: take.audioUrl,
      pronunciationRequest: take.requestText,
      pronunciationHc: take.hc,
      pronunciationSeconds: take.durationSeconds,
    },
  }));
  return {
    ok: true,
    already: false,
    spokenText: take.spokenText,
    requestText: take.requestText,
    durationSeconds: take.durationSeconds,
    hc: take.hc,
  };
}

async function patchHandoff(projectId: string, patch: (current: Handoff) => Handoff): Promise<void> {
  const project = await prisma.animationProject.findUnique({
    where: { id: projectId },
    select: { studioHandoffJson: true },
  });
  const current = (project?.studioHandoffJson && typeof project.studioHandoffJson === "object" && !Array.isArray(project.studioHandoffJson)
    ? project.studioHandoffJson
    : {}) as Handoff;
  await prisma.animationProject.update({
    where: { id: projectId },
    data: { studioHandoffJson: patch(current) as Prisma.InputJsonValue },
  });
}

export async function storeVoiceComparison(input: {
  user: SessionUser;
  projectId: string;
  speaker: string;
  body: Buffer;
}): Promise<{ ok: true } | { ok: false; status: number; code: string; message: string }> {
  if (input.speaker !== "cheff" && input.speaker !== "rasta") {
    return { ok: false, status: 400, code: "COMPARISON_SPEAKER", message: "The comparison is CHEFF or Rasta." };
  }
  if (input.body.length < 1000 || input.body.length > 8_000_000) {
    return { ok: false, status: 400, code: "COMPARISON_SIZE", message: "The comparison file is the wrong size." };
  }
  const project = await ownedProject(input.user.id, input.projectId);
  if (!project) return { ok: false, status: 404, code: "PROJECT_NOT_FOUND", message: "Project not found." };
  const stored = await persistQuotaCheckedBlob(input.user.id, {
    pathname: `studio/${input.user.id}/comedy/${input.projectId}/trial-compare-${input.speaker}.mp4`,
    body: input.body,
    contentType: "video/mp4",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: `trial-compare-${input.speaker}`, provider: "local" },
  });
  const speaker = input.speaker;
  await patchHandoff(input.projectId, (current) => ({
    ...current,
    performanceComparisons: {
      ...(current.performanceComparisons ?? {}),
      [speaker]: { url: stored.url, createdAt: new Date().toISOString() },
    },
  }));
  return { ok: true };
}

export async function prepareCheffWarningPose(input: {
  user: SessionUser;
  projectId: string;
}): Promise<
  | { ok: true; pose: { ready: true; hc: number; model: string }; already: boolean }
  | { ok: false; status: number; code: string; message: string }
> {
  const project = await ownedProject(input.user.id, input.projectId);
  if (!project) return { ok: false, status: 404, code: "PROJECT_NOT_FOUND", message: "Project not found." };
  const existing = (project.studioHandoffJson as Handoff | null)?.performancePose;
  if (existing?.url) {
    return { ok: true, pose: { ready: true, hc: existing.hc, model: existing.model }, already: true };
  }
  const plates = (project.studioHandoffJson as Handoff | null)?.generativeComedy?.plates;
  const gated = await withStudioCreditGate({
    user: input.user,
    actionType: "image_generation",
    projectId: input.projectId,
    confirmed: true,
    overrideCredits: COMEDY_STILL_HC,
    storage: { kind: "none" },
    execute: () => renderCheffWarningPose({
      ownerId: input.user.id,
      projectId: input.projectId,
      continuityUrl: plates?.garden,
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
      metadataJson: { invoicedUsd: null, test: "comedy_warning_pose", model: result.ok ? result.model : null },
    }),
  });
  if ("blocked" in gated) {
    return { ok: false, status: gated.blocked.status, code: "POSE_CHARGE_BLOCKED", message: "The pose was not started." };
  }
  if (!gated.result.ok) {
    return { ok: false, status: 502, code: gated.result.code, message: "The pose was not created." };
  }
  const pose: PerformancePose = {
    url: gated.result.url,
    model: gated.result.model,
    hc: gated.estimatedCredits ?? COMEDY_STILL_HC,
    reason: POSE_REASON,
    estimatedUsd: COMEDY_STILL_PROVIDER_USD,
    invoicedUsd: null,
    createdAt: new Date().toISOString(),
  };
  await patchHandoff(input.projectId, (current) => ({ ...current, performancePose: pose }));
  return { ok: true, pose: { ready: true, hc: pose.hc, model: pose.model }, already: false };
}

export async function readPerformanceCatalog(input: {
  userId: string;
  projectId: string;
}): Promise<{
  cheffComparison: boolean;
  rastaComparison: boolean;
  proof: boolean;
  pose: boolean;
} | null> {
  const project = await ownedProject(input.userId, input.projectId);
  if (!project) return null;
  const handoff = (project.studioHandoffJson ?? {}) as Handoff;
  const proof = handoff.performanceTrials?.[trialIdFor("cheff-punchline", "eleven_v3")]?.proof?.proofUrl;
  return {
    cheffComparison: Boolean(handoff.performanceComparisons?.cheff?.url),
    rastaComparison: Boolean(handoff.performanceComparisons?.rasta?.url),
    proof: Boolean(proof),
    pose: Boolean(handoff.performancePose?.url),
  };
}

export async function readComparisonUrl(input: {
  userId: string;
  projectId: string;
  speaker: "cheff" | "rasta";
}): Promise<string | null> {
  const project = await ownedProject(input.userId, input.projectId);
  if (!project) return null;
  const handoff = (project.studioHandoffJson ?? {}) as Handoff;
  return handoff.performanceComparisons?.[input.speaker]?.url ?? null;
}

export async function readPoseUrl(input: {
  userId: string;
  projectId: string;
}): Promise<string | null> {
  const project = await ownedProject(input.userId, input.projectId);
  if (!project) return null;
  const handoff = (project.studioHandoffJson ?? {}) as Handoff;
  return handoff.performancePose?.url ?? null;
}

export function publicTrial(trial: PerformanceTrial) {
  return {
    id: trial.id,
    lineId: trial.lineId,
    modelId: trial.modelId,
    speaker: trial.speaker,
    spokenText: trial.spokenText,
    requestText: trial.requestText,
    requestId: trial.requestId,
    historyId: trial.historyId,
    durationSeconds: trial.durationSeconds,
    hc: trial.hc,
    measuredCharacters: trial.measuredCharacters,
    estimatedUsd: trial.estimatedUsd,
    invoicedUsd: trial.invoicedUsd,
    status: trial.status,
    proof: trial.proof
      ? {
          status: trial.proof.status,
          motionTaskId: trial.proof.motionTaskId ?? null,
          motionCredits: trial.proof.motionCredits ?? null,
          motionHc: trial.proof.motionHc ?? null,
          lipsyncTaskId: trial.proof.lipsyncTaskId ?? null,
          lipsyncCredits: trial.proof.lipsyncCredits ?? null,
          lipsyncHc: trial.proof.lipsyncHc ?? null,
          durationSeconds: trial.proof.durationSeconds ?? null,
          error: trial.proof.error ?? null,
          ready: Boolean(trial.proof.proofUrl),
        }
      : null,
  };
}
