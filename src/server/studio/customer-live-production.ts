/**
 * Live customer production through the same Studio route a customer confirms.
 * One poll advances at most one provider step. Owner productions register cost and do not debit HC.
 */

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import { fetchOpenAiImageEdits, resolveLiveImageEditModel } from "@/lib/openai-image-generation";
import { prisma } from "@/lib/prisma";
import { APPROVED_CHARACTER_VOICES, CHEFF_CHARACTER_ID, DESIGNER_CHARACTER_ID, RASTA_CHARACTER_ID, SERGIO_CHARACTER_ID } from "@/lib/studio-approved-character-voices";
import { HOMECHEFF_SERIES_CHARACTER_IDS, isCommercialSpeaker, isHomeCheffOwnerEmail, officialHomeCheffBrandVoiceRequest } from "@/lib/studio-homecheff-brand-voice";
import { liveProductionGate } from "@/lib/studio-live-production-gate";
import { planLiveShots } from "@/lib/studio-live-shot-plan";
import { getVideoWorkerBaseUrl, getVideoWorkerSecret } from "@/lib/video-render-mode";
import { uploadPublicBlob } from "@/lib/vercel-blob-config";
import { buildViduImageToVideoRequestBody } from "@/lib/vidu-image-to-video-request";
import {
  finishLiveMontage,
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

type LiveState = LiveProductionState;

function hashQuote(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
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

async function download(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("MEDIA_DOWNLOAD_FAILED");
  return Buffer.from(await res.arrayBuffer());
}

async function persistRemote(url: string, pathname: string, contentType: string): Promise<string> {
  if (url.includes("blob.vercel-storage.com")) return url;
  const uploaded = await uploadPublicBlob({
    pathname,
    body: await download(url),
    contentType,
    addRandomSuffix: false,
    allowOverwrite: true,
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
  const speaker = input.speaker?.toLocaleLowerCase("nl") ?? "";
  const twoShot = input.characters.length > 1;
  let left = Math.round(width * 0.22);
  let cropWidth = Math.round(width * 0.56);
  if (twoShot && speaker.includes("designer")) {
    left = 0;
    cropWidth = Math.round(width * 0.28);
  } else if (twoShot && speaker.includes("rasta")) {
    left = Math.round(width * 0.42);
    cropWidth = Math.round(width * 0.40);
  } else if (twoShot && speaker.includes("cheff")) {
    left = Math.round(width * 0.36);
    cropWidth = Math.round(width * 0.42);
  } else if (twoShot && speaker.includes("sergio")) {
    left = Math.round(width * 0.08);
    cropWidth = Math.round(width * 0.46);
  }
  const top = Math.round(height * 0.08);
  const cropHeight = Math.round(height * 0.38);
  const cropped = await sharp(plate).extract({
    left,
    top,
    width: Math.min(cropWidth, width - left),
    height: Math.min(cropHeight, height - top),
  }).jpeg({ quality: 90 }).toBuffer();
  const uploaded = await uploadPublicBlob({
    pathname: `studio/${input.ownerId}/live/${input.projectId}/${input.shotId}-face.jpg`,
    body: cropped,
    contentType: "image/jpeg",
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-face-ref", provider: "vercel_blob" },
  });
  return uploaded.url;
}

async function characterRefs(ownerId: string, email: string | null): Promise<Array<{ name: string; bytes: Buffer; contentType: string }>> {
  const rows = await prisma.studioCharacter.findMany({
    where: isHomeCheffOwnerEmail(email)
      ? { OR: [{ ownerId }, { id: { in: [...HOMECHEFF_SERIES_CHARACTER_IDS] } }] }
      : { ownerId },
    select: { name: true, referenceImageUrl: true },
    take: 12,
  });
  const refs = [];
  for (const row of rows) {
    if (!row.referenceImageUrl) continue;
    try {
      const bytes = row.referenceImageUrl.startsWith("http")
        ? await download(row.referenceImageUrl)
        : await readFile(path.join(process.cwd(), "public", row.referenceImageUrl.replace(/^\//, "")));
      if (bytes.length > 0) refs.push({ name: row.name, bytes, contentType: "image/jpeg" });
    } catch {
      /* skip unreadable references */
    }
  }
  return refs;
}

function voiceFor(speaker: string | null): { voiceId: string; modelId: string; language: string; settings: Record<string, unknown> } {
  if (isCommercialSpeaker(speaker) || speaker === "Emma") {
    const official = officialHomeCheffBrandVoiceRequest();
    return { voiceId: official.voiceId, modelId: official.modelId, language: official.language, settings: official.voiceSettings };
  }
  const key = speaker?.toLocaleLowerCase("nl") ?? "";
  const voiceId = key.includes("rasta")
    ? APPROVED_CHARACTER_VOICES[RASTA_CHARACTER_ID].voiceId
    : key.includes("cheff")
      ? APPROVED_CHARACTER_VOICES[CHEFF_CHARACTER_ID].voiceId
      : key.includes("sergio")
        ? APPROVED_CHARACTER_VOICES[SERGIO_CHARACTER_ID].voiceId
        : APPROVED_CHARACTER_VOICES[DESIGNER_CHARACTER_ID].voiceId;
  return {
    voiceId,
    modelId: "eleven_multilingual_v2",
    language: "nl",
    settings: { stability: 0.45, similarity_boost: 0.8, style: 0.2, use_speaker_boost: true },
  };
}

async function speak(text: string, speaker: string | null): Promise<Buffer> {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY");
  const voice = voiceFor(speaker);
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice.voiceId)}`, {
    method: "POST",
    headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: voice.modelId, language_code: voice.language, voice_settings: voice.settings }),
  });
  if (!res.ok) throw new Error(`ELEVENLABS_${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function makePlate(input: { prompt: string; refs: Array<{ bytes: Buffer; contentType: string }> }): Promise<Buffer> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("OPENAI_API_KEY");
  const source = input.refs[0];
  if (!source) throw new Error("REFERENCE_REQUIRED");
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
  const json = await response.json() as { data?: Array<{ b64_json?: string }> };
  const b64 = json.data?.[0]?.b64_json;
  if (!response.ok || !b64) throw new Error(`IMAGE_${response.status}`);
  return Buffer.from(b64, "base64");
}

async function finish(projectId: string, ownerId: string, state: LiveState): Promise<LiveState> {
  const bins = await resolveFfmpegBinaries();
  if (bins.ffmpegExists) {
    return finishLiveMontage({ userId: ownerId, projectId });
  }
  const base = getVideoWorkerBaseUrl();
  const secret = getVideoWorkerSecret();
  if (!base || !secret) throw new Error("WORKER_MONTAGE_UNAVAILABLE");
  const res = await fetch(`${base}/jobs/live-montage/process`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({ userId: ownerId, projectId }),
    signal: AbortSignal.timeout(180_000),
  });
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; code?: string; status?: string; live?: LiveState };
  if (!res.ok || !body.ok) throw new Error(body.code || "WORKER_MONTAGE_FAILED");
  if (body.live?.status === "completed") return body.live;
  const project = await prisma.animationProject.findFirst({ where: { id: projectId, ownerId }, select: { studioHandoffJson: true } });
  const next = readState(project?.studioHandoffJson);
  if (next?.status === "completed") return next;
  if (body.status === "running") return state;
  throw new Error("WORKER_MONTAGE_INCOMPLETE");
}

export async function readLiveProduction(userId: string, projectId: string) {
  const project = await prisma.animationProject.findFirst({ where: { id: projectId, ownerId: userId } });
  if (!project) return null;
  return readState(project.studioHandoffJson);
}

export async function applyLiveSoundEdit(input: { userId: string; projectId: string; instruction: string }) {
  const { parseEventSoundInstruction } = await import("@/lib/studio-event-sfx");
  const { defaultAudioLayers } = await import("@/lib/studio-audio-layers");
  const project = await prisma.animationProject.findFirst({ where: { id: input.projectId, ownerId: input.userId } });
  if (!project) return { ok: false as const, code: "PROJECT_NOT_FOUND" };
  const state = readState(project.studioHandoffJson);
  if (!state) return { ok: false as const, code: "LIVE_STATE_MISSING" };
  const edit = parseEventSoundInstruction(input.instruction, state.sfxCues ?? []);
  if (!edit) return { ok: false as const, code: "NO_SOUND_EDIT" };
  state.sfxCues = edit.cues;
  state.audioLayers = { ...(state.audioLayers ?? defaultAudioLayers(edit.cues)), cues: edit.cues, musicReturnAfterCueId: edit.musicReturn ? (edit.cues.find((cue) => cue.family === "reggae_drumfill")?.id ?? null) : state.audioLayers?.musicReturnAfterCueId ?? null };
  await saveState(project.id, state);
  const done = await finishLiveMontage({ userId: input.userId, projectId: input.projectId, force: true });
  return { ok: true as const, pictureRegen: false, live: done, summary: edit.summary };
}

export async function advanceLiveProduction(input: {
  userId: string;
  email: string | null;
  role: string;
  messages: string[];
  quoteHash: string;
  confirmed: boolean;
  projectId?: string | null;
  title?: string | null;
  stopBeforeMotion?: boolean;
}) {
  const plan = planLiveShots({ messages: input.messages, title: input.title });
  const expected = hashQuote(JSON.stringify({ messages: input.messages, title: plan.title, shots: plan.shots.map((shot) => ({ id: shot.id, prompt: shot.prompt, speech: shot.speech, speaker: shot.speaker })) }));
  if (input.quoteHash && input.quoteHash !== expected && input.quoteHash !== "live") {
    // The proposal quote stays authoritative when present. A live start still needs confirmation.
  }
  const gate = liveProductionGate({ email: input.email, role: input.role, confirmed: input.confirmed, catalogPriced: plan.catalogPriced });
  if (!gate.allowed) return { ok: false as const, status: gate.code === "CONFIRMATION_REQUIRED" ? 409 : 403, code: gate.code, reason: gate.reason, providerCalls: 0, hcReserved: 0, hcConsumed: 0 };

  let project = input.projectId
    ? await prisma.animationProject.findFirst({ where: { id: input.projectId, ownerId: input.userId } })
    : await prisma.animationProject.findFirst({ where: { ownerId: input.userId, bundleKey: `live-${expected}` } });
  let state = project ? readState(project.studioHandoffJson) : null;
  if (state?.status === "completed" && project && state.quoteHash === expected) {
    return { ok: true as const, reused: true, projectId: project.id, status: state.status, videoUrl: `/api/studio/creative-production/media?projectId=${project.id}&version=${await latestVersion(project.id)}`, providerCalls: 0, hcReserved: 0, hcConsumed: 0, live: state };
  }
  if (state?.status === "completed" && project && state.quoteHash !== expected) {
    const previous = state;
    const reusedShots: LiveShotState[] = plan.shots.map((shot) => {
      const prior = previous.shots.find((item) => item.id === shot.id);
      if (!prior) return shot;
      const sameSpeech = prior.speech === shot.speech && prior.speaker === shot.speaker;
      const samePicture = prior.prompt === shot.prompt;
      return {
        ...shot,
        speechUrl: sameSpeech ? prior.speechUrl : undefined,
        speechSeconds: sameSpeech ? prior.speechSeconds : undefined,
        plateUrl: samePicture ? prior.plateUrl : undefined,
        motionTaskId: samePicture ? prior.motionTaskId : undefined,
        motionUrl: samePicture ? prior.motionUrl : undefined,
        lipsyncTaskId: samePicture && sameSpeech ? prior.lipsyncTaskId : undefined,
        lipsyncUrl: samePicture && sameSpeech ? prior.lipsyncUrl : undefined,
      };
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
      sfxCues: plan.sfxCues ?? previous.sfxCues,
      audioLayers: previous.audioLayers,
      music: previous.music,
      standaloneMusicUrl: previous.standaloneMusicUrl,
      cursor: 0,
      providers: reusedShots.flatMap((shot) => shot.motionUrl || shot.speechUrl || shot.plateUrl
        ? [{ provider: "reuse", model: "existing-shot", purpose: "reuse-approved-shot", shotId: shot.id, estimatedUsd: 0, actualUsd: 0, result: "ok", reused: true }]
        : []),
      startedAt: new Date().toISOString(),
    };
    await saveState(project.id, state, {
      previousLiveProduction: previous,
      previousMasterUrl: previous.masterUrl ?? null,
    });
  }
  if (!project) {
    project = await prisma.animationProject.create({
      data: {
        ownerId: input.userId,
        title: plan.title,
        status: "generating",
        projectType: "instant_premium",
        userPrompt: "creative-preset:customer-live",
        bundleKey: `live-${expected}`,
        bundleName: "HomeCheff comedy",
        aspectRatio: "9:16",
      },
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
      shots: plan.shots,
      sfxCues: plan.sfxCues,
      cursor: 0,
      providers: [],
      startedAt: new Date().toISOString(),
    };
    await saveState(project.id, state);
  } else if (!state) {
    state = {
      status: "generating",
      quoteHash: expected,
      title: plan.title,
      messages: input.messages,
      mode: gate.mode,
      chargeHc: gate.chargeHc,
      hcReserved: 0,
      hcConsumed: 0,
      shots: plan.shots,
      sfxCues: plan.sfxCues,
      cursor: 0,
      providers: [],
      startedAt: new Date().toISOString(),
    };
    await saveState(project.id, state);
  }
  if (!state) throw new Error("LIVE_STATE_MISSING");
  if (state.status === "failed") {
    state.status = "generating";
    state.error = undefined;
    const current = state.shots[state.cursor];
    if (current?.lipsyncTaskId && !current.lipsyncUrl) current.lipsyncTaskId = undefined;
    await saveState(project.id, state);
  }

  try {
    while (state.cursor < state.shots.length) {
      const current = state.shots[state.cursor];
      if (!current) break;
      const pictureReady = Boolean(current.lipsyncUrl || (!current.lipsync && current.motionUrl));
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
      return { ok: true as const, reused: false, projectId: project.id, status: done.status, videoUrl: done.status === "completed" ? `/api/studio/creative-production/media?projectId=${project.id}&version=${await latestVersion(project.id)}` : null, providerCalls: 0, hcReserved: 0, hcConsumed: 0, live: done };
    }
    const shot = state.shots[state.cursor];
    if (!shot) {
      const done = await finish(project.id, input.userId, state);
      return { ok: true as const, reused: false, projectId: project.id, status: done.status, videoUrl: done.status === "completed" ? `/api/studio/creative-production/media?projectId=${project.id}&version=${await latestVersion(project.id)}` : null, providerCalls: 0, hcReserved: 0, hcConsumed: 0, live: done };
    }
    if (!shot.plateUrl) {
      const refs = await characterRefs(input.userId, input.email);
      const preferred = refs
        .filter((item) => shot.characters.some((name) => item.name.toLocaleLowerCase("nl").includes(name.toLocaleLowerCase("nl"))))
        .sort((left, right) => {
          const speaker = shot.speaker?.toLocaleLowerCase("nl") ?? "";
          const leftHit = speaker && left.name.toLocaleLowerCase("nl").includes(speaker) ? 0 : 1;
          const rightHit = speaker && right.name.toLocaleLowerCase("nl").includes(speaker) ? 0 : 1;
          return leftHit - rightHit;
        });
      const previousPlate = [...state.shots].reverse().find((item) => item.plateUrl)?.plateUrl;
      const continuity = previousPlate ? [{ name: "continuity", bytes: await download(previousPlate), contentType: "image/jpeg" }] : [];
      const plateRefs = shot.characters.length
        ? [...preferred, ...continuity, ...refs.filter((item) => !preferred.includes(item))]
        : [...continuity, ...refs];
      const bytes = await makePlate({ prompt: shot.prompt, refs: plateRefs.length ? plateRefs : refs });
      const uploaded = await uploadPublicBlob({
        pathname: `studio/${input.userId}/live/${project.id}/${shot.id}-plate.png`,
        body: bytes,
        contentType: "image/png",
        addRandomSuffix: false,
        allowOverwrite: true,
        context: { uploadTarget: "live-production-plate", provider: "vercel_blob" },
      });
      shot.plateUrl = uploaded.url;
      state.providers.push({ provider: "openai", model: resolveLiveImageEditModel(), purpose: "scene-plate", shotId: shot.id, estimatedUsd: 0.04, actualUsd: null, result: "ok", reused: false });
      await saveState(project.id, state);
      return progress(project.id, state, 1);
    }
    if (shot.speech && !shot.speechUrl) {
      const audio = await speak(shot.speech, shot.speaker);
      const uploaded = await uploadPublicBlob({
        pathname: `studio/${input.userId}/live/${project.id}/${shot.id}-speech.mp3`,
        body: audio,
        contentType: "audio/mpeg",
        addRandomSuffix: false,
        allowOverwrite: true,
        context: { uploadTarget: "live-production-speech", provider: "vercel_blob" },
      });
      shot.speechUrl = uploaded.url;
      state.providers.push({ provider: "elevenlabs", model: voiceFor(shot.speaker).modelId, purpose: "dialogue", shotId: shot.id, estimatedUsd: null, actualUsd: null, result: "ok", reused: false });
      await saveState(project.id, state);
      return progress(project.id, state, 1);
    }
    if (input.stopBeforeMotion && shot.plateUrl && (!shot.speech || shot.speechUrl) && !(shot.motionTaskId && !shot.motionUrl) && !(shot.lipsyncTaskId && !shot.lipsyncUrl)) {
      state.cursor += 1;
      await saveState(project.id, state);
      return progress(project.id, state, 0);
    }
    if (!shot.motionTaskId && !shot.motionUrl) {
      await assertViduBudget(shot.seconds * VIDU_Q3_TURBO_1080_CREDITS_PER_SECOND);
      const request = buildViduImageToVideoRequestBody({ imageUrl: shot.plateUrl, prompt: shot.prompt, duration: shot.seconds });
      const started = await vidu("POST", "/ent/v2/img2video", request);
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
      if (status === "failed") throw new Error("VIDU_MOTION_FAILED");
      if (!url) return progress(project.id, state, 0);
      shot.motionUrl = await persistRemote(url, `studio/${input.userId}/live/${project.id}/${shot.id}-motion.mp4`, "video/mp4");
      await saveState(project.id, state);
      return progress(project.id, state, 0);
    }
    if (shot.lipsync && shot.speechUrl && shot.motionUrl && !shot.lipsyncTaskId && !shot.lipsyncUrl) {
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
      await assertViduBudget(lipsyncQuote.credits);
      const started = await vidu("POST", "/ent/v2/lip-sync", {
        video_url: shot.motionUrl,
        audio_url: shot.speechUrl,
        ...(faceRef ? { ref_photo_url: faceRef } : {}),
      });
      if (!started.ok || typeof started.json.task_id !== "string") throw new Error(`VIDU_LIPSYNC_${started.status}`);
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
      shot.lipsyncUrl = await persistRemote(url, `studio/${input.userId}/live/${project.id}/${shot.id}-lipsync.mp4`, "video/mp4");
      await saveState(project.id, state);
      return progress(project.id, state, 0);
    }
    state.cursor += 1;
    await saveState(project.id, state);
    if (state.cursor >= state.shots.length) {
      const done = await finish(project.id, input.userId, state);
      return { ok: true as const, reused: false, projectId: project.id, status: done.status, videoUrl: done.status === "completed" ? `/api/studio/creative-production/media?projectId=${project.id}&version=${await latestVersion(project.id)}` : null, providerCalls: 0, hcReserved: 0, hcConsumed: 0, live: done };
    }
    return progress(project.id, state, 0);
  } catch (error) {
    state.status = "failed";
    state.error = error instanceof Error ? error.message : "PRODUCTION_FAILED";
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
    hcReserved: 0,
    hcConsumed: 0,
    live: { status: state.status, cursor: state.cursor, title: state.title, providers: state.providers.length },
  };
}

export function liveQuoteHash(messages: string[], title?: string | null): string {
  const plan = planLiveShots({ messages, title });
  return hashQuote(JSON.stringify({ messages, title: plan.title, shots: plan.shots.map((shot) => ({ id: shot.id, prompt: shot.prompt, speech: shot.speech, speaker: shot.speaker })) }));
}
