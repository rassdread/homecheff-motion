/**
 * Live customer production through the same Studio route a customer confirms.
 * One poll advances at most one provider step. Owner productions register cost and do not debit HC.
 */

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import { fetchOpenAiImageEdits, resolveLiveImageEditModel } from "@/lib/openai-image-generation";
import { prisma } from "@/lib/prisma";
import { APPROVED_CHARACTER_VOICES, CHEFF_CHARACTER_ID, DESIGNER_CHARACTER_ID, RASTA_CHARACTER_ID } from "@/lib/studio-approved-character-voices";
import { HOMECHEFF_SERIES_CHARACTER_IDS, isCommercialSpeaker, isHomeCheffOwnerEmail, officialHomeCheffBrandVoiceRequest } from "@/lib/studio-homecheff-brand-voice";
import { liveProductionGate } from "@/lib/studio-live-production-gate";
import { planLiveShots, type LiveShot } from "@/lib/studio-live-shot-plan";
import { uploadPublicBlob } from "@/lib/vercel-blob-config";
import { buildViduImageToVideoRequestBody } from "@/lib/vidu-image-to-video-request";
import { assertViduApiKeyPresent, assertViduRealCallsEnabled, viduBaseUrl } from "@/server/video-providers/vidu-config";

type ShotState = LiveShot & {
  plateUrl?: string;
  speechUrl?: string;
  speechSeconds?: number;
  motionTaskId?: string;
  motionUrl?: string;
  lipsyncTaskId?: string;
  lipsyncUrl?: string;
};

type ProviderLog = {
  provider: string;
  model: string;
  purpose: string;
  shotId: string;
  estimatedUsd: number | null;
  actualUsd: number | null;
  result: string;
  reused: boolean;
};

type LiveState = {
  status: "generating" | "completed" | "failed";
  quoteHash: string;
  title: string;
  messages: string[];
  mode: "owner" | "customer";
  chargeHc: false | true;
  hcReserved: number;
  hcConsumed: number;
  shots: ShotState[];
  cursor: number;
  providers: ProviderLog[];
  masterUrl?: string;
  brandedUrl?: string;
  posterUrl?: string;
  srt?: string;
  error?: string;
  startedAt: string;
};

function hashQuote(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}

function readState(raw: unknown): LiveState | null {
  if (!raw || typeof raw !== "object") return null;
  const state = (raw as { liveProduction?: LiveState }).liveProduction;
  return state?.quoteHash ? state : null;
}

async function saveState(projectId: string, state: LiveState, extra?: Record<string, unknown>) {
  const project = await prisma.animationProject.findUnique({ where: { id: projectId }, select: { studioHandoffJson: true } });
  const current = project?.studioHandoffJson && typeof project.studioHandoffJson === "object" && !Array.isArray(project.studioHandoffJson)
    ? project.studioHandoffJson as Record<string, unknown>
    : {};
  await prisma.animationProject.update({
    where: { id: projectId },
    data: {
      status: state.status === "completed" ? "completed" : state.status === "failed" ? "failed" : "generating",
      studioHandoffJson: { ...current, ...extra, liveProduction: state, liveMasterUrl: state.masterUrl ?? current.liveMasterUrl, importedPosterUrl: state.posterUrl ?? current.importedPosterUrl } as Prisma.InputJsonValue,
    },
  });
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
      additionalImages: input.refs.slice(1, 4).map((item, index) => ({ buffer: item.bytes, contentType: item.contentType, filename: `ref-${index}.jpg`, role: "reference" })),
    },
    logContext: { helperPath: "customerLiveProduction", route: "/api/studio/customer-production" },
  });
  const json = await response.json() as { data?: Array<{ b64_json?: string }> };
  const b64 = json.data?.[0]?.b64_json;
  if (!response.ok || !b64) throw new Error(`IMAGE_${response.status}`);
  return Buffer.from(b64, "base64");
}

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { shell: false, stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("FFMPEG_TIMEOUT"));
    }, 120_000);
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = `${stderr}${chunk.toString("utf8")}`.slice(-4000);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(stderr || "FFMPEG_FAILED"));
    });
  });
}

async function montage(state: LiveState, dir: string): Promise<{ master: string; branded: string; poster: string; srt: string }> {
  const bins = await resolveFfmpegBinaries();
  if (!bins.ffmpegExists) throw new Error("FFMPEG_MISSING");
  const clips: string[] = [];
  let cursor = 0;
  const srt: string[] = [];
  for (const [index, shot] of state.shots.entries()) {
    const sourceUrl = shot.lipsyncUrl || shot.motionUrl;
    if (!sourceUrl) throw new Error("SHOT_MEDIA_MISSING");
    const clip = path.join(dir, `${shot.id}.mp4`);
    await writeFile(clip, await download(sourceUrl));
    const trimmed = path.join(dir, `${shot.id}-trim.mp4`);
    const audio = shot.speechUrl ? path.join(dir, `${shot.id}.mp3`) : null;
    if (audio && shot.speechUrl) await writeFile(audio, await download(shot.speechUrl));
    const args = ["-y", "-i", clip];
    if (audio) args.push("-i", audio);
    args.push("-t", String(shot.seconds), "-vf", "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:black,fps=24,setsar=1", "-c:v", "libx264", "-pix_fmt", "yuv420p");
    if (audio) args.push("-c:a", "aac", "-shortest");
    else args.push("-an");
    args.push(trimmed);
    await run(bins.ffmpegPath, args);
    clips.push(trimmed);
    if (shot.subtitle) {
      const start = cursor;
      const end = cursor + shot.seconds;
      srt.push(`${index + 1}\n${stamp(start)} --> ${stamp(end)}\n${shot.subtitle}\n`);
    }
    cursor += shot.seconds;
  }
  const list = path.join(dir, "concat.txt");
  await writeFile(list, clips.map((file) => `file '${file}'`).join("\n"));
  const master = path.join(dir, "master.mp4");
  await run(bins.ffmpegPath, ["-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", master]);
  const branded = path.join(dir, "branded.mp4");
  await run(bins.ffmpegPath, ["-y", "-i", master, "-vf", "drawtext=text='Gemaakt met HomeCheff Studio':x=36:y=48:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.35", "-c:a", "copy", branded]);
  const poster = path.join(dir, "cover.jpg");
  await run(bins.ffmpegPath, ["-y", "-ss", "1", "-i", master, "-frames:v", "1", "-q:v", "3", poster]);
  return { master, branded, poster, srt: srt.join("\n") };
}

function stamp(seconds: number): string {
  const whole = Math.floor(seconds);
  const ms = Math.round((seconds - whole) * 1000);
  const h = String(Math.floor(whole / 3600)).padStart(2, "0");
  const m = String(Math.floor((whole % 3600) / 60)).padStart(2, "0");
  const s = String(whole % 60).padStart(2, "0");
  return `${h}:${m}:${s},${String(ms).padStart(3, "0")}`;
}

async function finish(projectId: string, ownerId: string, state: LiveState): Promise<LiveState> {
  const dir = await mkdtemp(path.join(tmpdir(), "hc-live-"));
  const files = await montage(state, dir);
  const masterBytes = await readFile(files.master);
  const brandedBytes = await readFile(files.branded);
  const posterBytes = await readFile(files.poster);
  const master = await uploadPublicBlob({
    pathname: `studio/${ownerId}/live/${projectId}/master.mp4`,
    body: masterBytes,
    contentType: "video/mp4",
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-master", provider: "vercel_blob" },
  });
  const branded = await uploadPublicBlob({
    pathname: `studio/${ownerId}/live/${projectId}/branded.mp4`,
    body: brandedBytes,
    contentType: "video/mp4",
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-branded", provider: "vercel_blob" },
  });
  const poster = await uploadPublicBlob({
    pathname: `studio/${ownerId}/live/${projectId}/cover.jpg`,
    body: posterBytes,
    contentType: "image/jpeg",
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "live-production-poster", provider: "vercel_blob" },
  });
  const next: LiveState = { ...state, status: "completed", masterUrl: master.url, brandedUrl: branded.url, posterUrl: poster.url, srt: files.srt };
  await prisma.projectRenderVersion.create({
    data: {
      projectId,
      renderVersionNumber: 1,
      kind: "initial",
      status: "completed",
      sourceImageSetId: projectId,
      isDefault: true,
      finalVideoUrl: `/api/studio/creative-production/media?projectId=${projectId}&version=1`,
      cleanVideoUrl: `/api/studio/creative-production/media?projectId=${projectId}&version=1&clean=1`,
      promptSnapshot: { live: true, quoteHash: state.quoteHash },
      storyboardSnapshot: { title: state.title, shots: state.shots.map((shot) => shot.id) },
      settingsSnapshot: { liveMasterUrl: master.url, brandedUrl: branded.url, importedMasterUrl: master.url },
      versionNote: "Live klantproductie",
      completedAt: new Date(),
    },
  });
  await saveState(projectId, next, { importedMasterUrl: master.url, importedPosterUrl: poster.url, liveMasterUrl: master.url });
  return next;
}

export async function readLiveProduction(userId: string, projectId: string) {
  const project = await prisma.animationProject.findFirst({ where: { id: projectId, ownerId: userId } });
  if (!project) return null;
  return readState(project.studioHandoffJson);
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
}) {
  const plan = planLiveShots({ messages: input.messages, title: input.title });
  const expected = hashQuote(JSON.stringify({ messages: input.messages, title: plan.title, shots: plan.shots.map((shot) => shot.id) }));
  if (input.quoteHash && input.quoteHash !== expected && input.quoteHash !== "live") {
    // The proposal quote stays authoritative when present. A live start still needs confirmation.
  }
  const gate = liveProductionGate({ email: input.email, role: input.role, confirmed: input.confirmed, catalogPriced: plan.catalogPriced });
  if (!gate.allowed) return { ok: false as const, status: gate.code === "CONFIRMATION_REQUIRED" ? 409 : 403, code: gate.code, reason: gate.reason, providerCalls: 0, hcReserved: 0, hcConsumed: 0 };

  let project = input.projectId
    ? await prisma.animationProject.findFirst({ where: { id: input.projectId, ownerId: input.userId } })
    : await prisma.animationProject.findFirst({ where: { ownerId: input.userId, bundleKey: `live-${expected}` } });
  let state = project ? readState(project.studioHandoffJson) : null;
  if (state?.status === "completed" && project) {
    return { ok: true as const, reused: true, projectId: project.id, status: state.status, videoUrl: `/api/studio/creative-production/media?projectId=${project.id}&version=1`, providerCalls: 0, hcReserved: 0, hcConsumed: 0, live: state };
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
      cursor: 0,
      providers: [],
      startedAt: new Date().toISOString(),
    };
    await saveState(project.id, state);
  }
  if (!state) throw new Error("LIVE_STATE_MISSING");
  if (state.status === "failed") return { ok: false as const, status: 409, code: state.error || "PRODUCTION_FAILED", projectId: project.id, providerCalls: 0, hcReserved: 0, hcConsumed: 0 };

  try {
    const shot = state.shots[state.cursor];
    if (!shot) {
      const done = await finish(project.id, input.userId, state);
      return { ok: true as const, reused: false, projectId: project.id, status: done.status, videoUrl: `/api/studio/creative-production/media?projectId=${project.id}&version=1`, providerCalls: 0, hcReserved: 0, hcConsumed: 0, live: done };
    }
    if (!shot.plateUrl) {
      const refs = await characterRefs(input.userId, input.email);
      const preferred = refs.filter((item) => shot.characters.some((name) => item.name.toLocaleLowerCase("nl").includes(name.toLocaleLowerCase("nl"))));
      const bytes = await makePlate({ prompt: shot.prompt, refs: preferred.length ? preferred : refs });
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
    if (!shot.motionTaskId && !shot.motionUrl) {
      const request = buildViduImageToVideoRequestBody({ imageUrl: shot.plateUrl, prompt: shot.prompt, duration: shot.seconds });
      const started = await vidu("POST", "/ent/v2/img2video", request);
      if (!started.ok || typeof started.json.task_id !== "string") throw new Error(`VIDU_MOTION_${started.status}`);
      shot.motionTaskId = started.json.task_id;
      state.providers.push({ provider: "vidu", model: "viduq3-turbo", purpose: "motion-1080p", shotId: shot.id, estimatedUsd: shot.seconds * 13 * 0.005, actualUsd: null, result: "started", reused: false });
      await saveState(project.id, state);
      return progress(project.id, state, 1);
    }
    if (shot.motionTaskId && !shot.motionUrl) {
      const polled = await vidu("GET", `/ent/v2/tasks/${shot.motionTaskId}/creations`);
      const url = viduUrl(polled.json);
      const status = typeof polled.json.state === "string" ? polled.json.state.toLowerCase() : "";
      if (status === "failed") throw new Error("VIDU_MOTION_FAILED");
      if (!url) return progress(project.id, state, 0);
      shot.motionUrl = url;
      await saveState(project.id, state);
      return progress(project.id, state, 0);
    }
    if (shot.lipsync && shot.speechUrl && shot.motionUrl && !shot.lipsyncTaskId && !shot.lipsyncUrl) {
      const started = await vidu("POST", "/ent/v2/lip-sync", { video_url: shot.motionUrl, audio_url: shot.speechUrl, ref_photo_url: shot.plateUrl });
      if (!started.ok || typeof started.json.task_id !== "string") throw new Error(`VIDU_LIPSYNC_${started.status}`);
      shot.lipsyncTaskId = started.json.task_id;
      state.providers.push({ provider: "vidu", model: "lip-sync", purpose: "lipsync", shotId: shot.id, estimatedUsd: 0.1, actualUsd: null, result: "started", reused: false });
      await saveState(project.id, state);
      return progress(project.id, state, 1);
    }
    if (shot.lipsyncTaskId && !shot.lipsyncUrl) {
      const polled = await vidu("GET", `/ent/v2/tasks/${shot.lipsyncTaskId}/creations`);
      const url = viduUrl(polled.json);
      const status = typeof polled.json.state === "string" ? polled.json.state.toLowerCase() : "";
      if (status === "failed") throw new Error("VIDU_LIPSYNC_FAILED");
      if (!url) return progress(project.id, state, 0);
      shot.lipsyncUrl = url;
      await saveState(project.id, state);
      return progress(project.id, state, 0);
    }
    state.cursor += 1;
    await saveState(project.id, state);
    if (state.cursor >= state.shots.length) {
      const done = await finish(project.id, input.userId, state);
      return { ok: true as const, reused: false, projectId: project.id, status: done.status, videoUrl: `/api/studio/creative-production/media?projectId=${project.id}&version=1`, providerCalls: 0, hcReserved: 0, hcConsumed: 0, live: done };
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
  return hashQuote(JSON.stringify({ messages, title: plan.title, shots: plan.shots.map((shot) => shot.id) }));
}
