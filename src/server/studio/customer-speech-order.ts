/**
 * One approved project becomes one speech order per line.
 * A usable file is never ordered again. A missing file after a claim is
 * recovered from the provider history before any new request.
 */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, open, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { settingsForModel } from "@/lib/elevenlabs-voice";
import { decideSpeechOrder, type SpeechSendResult } from "@/lib/studio-2-speech-gate";
import { performanceMaySend, performanceRevision, wireSpeechProject } from "@/lib/studio-2-performance";
import { preparedSpeechRevision } from "@/lib/studio-2-revision";
import { buildSpeechOrders, quoteSpeechOrders, speechProjectById, workingAudioContext, type SpeechOrder, type SpeechProject } from "@/lib/studio-2-speech-project";
import {
  APPROVED_CHARACTER_VOICES,
  CHEFF_CHARACTER_ID,
  DESIGNER_CHARACTER_ID,
  RASTA_CHARACTER_ID,
} from "@/lib/studio-approved-character-voices";
import { STUDIO_VOICE_PROFILE_PRESETS } from "@/lib/studio-voice-profiles";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { LOCAL_TEST_CUSTOMER_EMAIL } from "@/server/auth/local-test-customer";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";
import { assembleSpeechMix } from "@/server/studio/customer-speech-mix";
import { HOMECHEFF_BRAND_VOICE_ID, isCommercialSpeaker, officialHomeCheffBrandVoiceRequest } from "@/lib/studio-homecheff-brand-voice";

const SERGIO_VOICE_ID = "1c1Hg7vr1SSa6iuEnDTU";

const VOICE_IDS: Record<string, string> = {
  "local-episode-onder-de-lampen:designer": APPROVED_CHARACTER_VOICES[DESIGNER_CHARACTER_ID].voiceId,
  "local-episode-onder-de-lampen:rasta": APPROVED_CHARACTER_VOICES[RASTA_CHARACTER_ID].voiceId,
  "local-episode-onder-de-lampen:sergio": SERGIO_VOICE_ID,
  "local-episode-onder-de-lampen:cheff": APPROVED_CHARACTER_VOICES[CHEFF_CHARACTER_ID].voiceId,
  "local-episode-o-dennenboom:designer": APPROVED_CHARACTER_VOICES[DESIGNER_CHARACTER_ID].voiceId,
  "local-episode-o-dennenboom:rasta": APPROVED_CHARACTER_VOICES[RASTA_CHARACTER_ID].voiceId,
  "local-episode-o-dennenboom:cheff": APPROVED_CHARACTER_VOICES[CHEFF_CHARACTER_ID].voiceId,
  "local-episode-o-dennenboom:emma": HOMECHEFF_BRAND_VOICE_ID,
  "local-episode-o-dennenboom:commercial": HOMECHEFF_BRAND_VOICE_ID,
};

function voiceIdFor(order: SpeechOrder): string | null {
  if (isCommercialSpeaker(order.speakerId)) return HOMECHEFF_BRAND_VOICE_ID;
  return VOICE_IDS[`${order.projectId}:${order.speakerId}`] ?? null;
}

function speechRequestBody(order: SpeechOrder, voiceId: string | null) {
  const official = voiceId === HOMECHEFF_BRAND_VOICE_ID ? officialHomeCheffBrandVoiceRequest() : null;
  const planned = official
    ? { settings: official.voiceSettings }
    : settingsForModel(order.modelId, {
        ...STUDIO_VOICE_PROFILE_PRESETS.warm_narrator,
        stability: order.stability,
        similarity: order.similarity,
        style: order.style,
      });
  return {
    text: order.sentText,
    model_id: official?.modelId ?? order.modelId,
    language_code: official?.language ?? order.language,
    voice_settings: planned.settings,
  };
}

export type LineRecord = {
  lineId: string;
  speakerId: string;
  speakerName: string;
  voiceName: string;
  modelId: string;
  text: string;
  sentText: string;
  quoteUsd: number;
  costUsd: number;
  status: string;
  providerRef: string | null;
  file: string | null;
  durationSeconds: number | null;
  maxDb: number | null;
  meanDb: number | null;
  leadingSilence: number | null;
  trailingSilence: number | null;
  reused: boolean;
  attempt: number;
  at: string;
  commercialPublication: "unverified";
};

function root(): string {
  return path.join(process.cwd(), ".local-media", "speech");
}

function lineKey(order: SpeechOrder, voiceId: string): string {
  return createHash("sha256")
    .update([order.projectId, order.versionId, order.lineId, order.sentText, voiceId, order.modelId].join("|"))
    .digest("hex")
    .slice(0, 20);
}

function measure(file: string): { duration: number; maxDb: number; meanDb: number; leadingSilence: number; trailingSilence: number } | null {
  const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file], { encoding: "utf8" });
  const duration = Number(probe.stdout.trim());
  if (!Number.isFinite(duration) || duration < 0.35) return null;
  const volume = spawnSync("ffmpeg", ["-i", file, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" });
  const maxDb = Number(/max_volume:\s*(-?\d+(?:\.\d+)?) dB/.exec(volume.stderr)?.[1]);
  const meanDb = Number(/mean_volume:\s*(-?\d+(?:\.\d+)?) dB/.exec(volume.stderr)?.[1]);
  if (!Number.isFinite(maxDb) || maxDb < -45) return null;
  const silence = spawnSync("ffmpeg", ["-i", file, "-af", "silencedetect=noise=-40dB:d=0.15", "-f", "null", "-"], { encoding: "utf8" });
  const starts = [...silence.stderr.matchAll(/silence_start: (-?\d+(?:\.\d+)?)/g)].map((item) => Number(item[1]));
  const ends = [...silence.stderr.matchAll(/silence_end: (-?\d+(?:\.\d+)?)/g)].map((item) => Number(item[1]));
  const leadingSilence = starts[0] !== undefined && starts[0] < 0.08 ? ends[0] ?? 0 : 0;
  const last = starts[starts.length - 1];
  const trailingSilence = last !== undefined && last > duration - 1.5 && ends.length < starts.length ? duration - last : 0;
  return { duration, maxDb, meanDb, leadingSilence, trailingSilence };
}

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return null;
  }
}

async function historyAudio(key: string, text: string, voiceId: string): Promise<{ audio: Buffer; providerRef: string } | null> {
  const listed = await fetch("https://api.elevenlabs.io/v1/history?page_size=100", { headers: { "xi-api-key": key } });
  if (!listed.ok) return null;
  const body = await listed.json() as { history?: { history_item_id: string; request_id?: string; text?: string; voice_id?: string }[] };
  const hit = body.history?.find((item) => item.text === text && item.voice_id === voiceId);
  if (!hit) return null;
  const audio = await fetch(`https://api.elevenlabs.io/v1/history/${hit.history_item_id}/audio`, {
    headers: { "xi-api-key": key, Accept: "audio/mpeg" },
  });
  if (!audio.ok) return null;
  return { audio: Buffer.from(await audio.arrayBuffer()), providerRef: hit.request_id || hit.history_item_id };
}

async function sendProjectSpeech(projectId: string): Promise<SpeechSendResult & { records: LineRecord[] }> {
  const project = speechProjectById(projectId);
  if (!project) return { sent: false, providerRef: null, providerCalls: 0, records: [] };
  const orders = buildSpeechOrders(project);
  const quote = quoteSpeechOrders(orders, project.ceilingUsd);
  if (!quote.withinCeiling) return { sent: false, providerRef: null, providerCalls: 0, records: [] };
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) return { sent: false, providerRef: null, providerCalls: 0, records: [] };
  const dir = path.join(root(), project.projectId);
  const claimDir = path.join(process.cwd(), ".local-media", "orders", "speech", project.projectId);
  await mkdir(dir, { recursive: true });
  await mkdir(claimDir, { recursive: true });
  const lockPath = path.join(claimDir, "batch.lock");
  try {
    const handle = await open(lockPath, "wx");
    await handle.writeFile(JSON.stringify({ status: "running", at: new Date().toISOString() }));
    await handle.close();
  } catch {
    const existing = await readJson<{ status?: string; at?: string }>(lockPath);
    const saved = await readSpeechManifest(project.projectId);
    const finished = saved?.records.filter((record) => record.status === "COMPLETED").length === orders.length;
    if (finished && saved) {
      return {
        sent: true,
        providerRef: saved.records.find((record) => record.providerRef)?.providerRef ?? null,
        providerCalls: 0,
        records: saved.records,
      };
    }
    const age = existing?.at ? Date.now() - Date.parse(existing.at) : 0;
    if (existing?.status === "running" && age < 180000) {
      return { sent: false, providerRef: null, providerCalls: 0, records: saved?.records ?? [] };
    }
  }
  const records: LineRecord[] = [];
  let spent = 0;
  let calls = 0;
  let stopped = false;
  try {
  for (const order of orders) {
    const voiceId = voiceIdFor(order);
    const claimFile = path.join(claimDir, `${lineKey(order, voiceId ?? "none")}.json`);
    const audioFile = path.join(dir, `${order.lineId}-${lineKey(order, voiceId ?? "none")}.mp3`);
    const previous = await readJson<LineRecord>(claimFile);
    const previousFile = previous?.file ? await stat(previous.file).catch(() => null) : null;
    const previousMeasure = previousFile?.isFile() && previous?.file ? measure(previous.file) : null;
    if (previous?.status === "COMPLETED" && previousMeasure) {
      spent += previous.costUsd;
      records.push({ ...previous, reused: true, durationSeconds: previousMeasure.duration, maxDb: previousMeasure.maxDb, meanDb: previousMeasure.meanDb });
      continue;
    }
    if (previous && !previousMeasure) {
      const recovered = key && voiceId ? await historyAudio(key, order.sentText, voiceId) : null;
      if (recovered && recovered.audio.length > 1500) {
        await writeFile(audioFile, recovered.audio);
        const recoveredMeasure = measure(audioFile);
        if (recoveredMeasure) {
          const record: LineRecord = {
            ...blank(order, voiceId),
            status: "COMPLETED",
            providerRef: recovered.providerRef,
            file: audioFile,
            costUsd: order.costUsd,
            reused: true,
            attempt: previous.attempt || 1,
            ...silenceFields(recoveredMeasure),
          };
          await writeFile(claimFile, JSON.stringify(record));
          spent += order.costUsd;
          records.push(record);
          continue;
        }
      }
      records.push({ ...(previous ?? blank(order, voiceId)), status: "FAILED", reused: false });
      stopped = true;
      break;
    }
    if (!voiceId || spent + order.costUsd > project.ceilingUsd + 0.000001) {
      stopped = true;
      records.push({ ...blank(order, voiceId), status: "BLOCKED" });
      break;
    }
    const draft: LineRecord = { ...blank(order, voiceId), status: "SUBMITTED", attempt: 1 };
    try {
      const handle = await open(claimFile, "wx");
      await handle.writeFile(JSON.stringify(draft));
      await handle.close();
    } catch {
      records.push({ ...draft, status: "FAILED" });
      stopped = true;
      break;
    }
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify(speechRequestBody(order, voiceId)),
    });
    calls += 1;
    const providerRef = response.headers.get("request-id");
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!response.ok || !providerRef || bytes.length < 1500) {
      const failed = { ...draft, status: "FAILED", providerRef, attempt: 1 };
      await writeFile(claimFile, JSON.stringify(failed));
      records.push(failed);
      stopped = true;
      break;
    }
    await writeFile(audioFile, bytes);
    const taken = measure(audioFile);
    if (!taken) {
      const failed = { ...draft, status: "FAILED", providerRef, file: audioFile, costUsd: order.costUsd, attempt: 1 };
      await writeFile(claimFile, JSON.stringify(failed));
      records.push(failed);
      stopped = true;
      break;
    }
    const record: LineRecord = {
      ...draft,
      status: "COMPLETED",
      providerRef,
      file: audioFile,
      costUsd: order.costUsd,
      reused: false,
      attempt: 1,
      ...silenceFields(taken),
    };
    await writeFile(claimFile, JSON.stringify(record));
    spent += order.costUsd;
    records.push(record);
  }
  await writeFile(path.join(dir, "manifest.json"), JSON.stringify({ projectId, records, calls, spent, stopped, at: new Date().toISOString() }));
  } finally {
    await writeFile(lockPath, JSON.stringify({ status: stopped ? "failed" : "done", at: new Date().toISOString() })).catch(() => undefined);
  }
  const complete = records.length === orders.length && records.every((record) => record.status === "COMPLETED");
  if (records.some((record) => record.file)) {
    await assembleSpeechMix(project.projectId, records).catch(() => undefined);
  }
  return {
    sent: complete,
    providerRef: records.find((record) => record.providerRef)?.providerRef ?? null,
    providerCalls: calls,
    records,
  };
}

function blank(order: SpeechOrder, voiceId: string | null): LineRecord {
  return {
    lineId: order.lineId,
    speakerId: order.speakerId,
    speakerName: order.speakerName,
    voiceName: order.voiceName,
    modelId: order.modelId,
    text: order.text,
    sentText: order.sentText,
    quoteUsd: order.costUsd,
    costUsd: 0,
    status: "DRAFT",
    providerRef: null,
    file: null,
    durationSeconds: null,
    maxDb: null,
    meanDb: null,
    leadingSilence: null,
    trailingSilence: null,
    reused: false,
    attempt: 0,
    at: new Date().toISOString(),
    commercialPublication: "unverified",
  };
}

function silenceFields(measure: { duration: number; maxDb: number; meanDb: number; leadingSilence: number; trailingSilence: number }) {
  return {
    durationSeconds: measure.duration,
    maxDb: measure.maxDb,
    meanDb: measure.meanDb,
    leadingSilence: measure.leadingSilence,
    trailingSilence: measure.trailingSilence,
  };
}

export async function readSpeechManifest(projectId: string): Promise<{ records: LineRecord[]; mixes: Record<string, string>; revision: LineRecord[]; performance: LineRecord[]; wire: LineRecord[] } | null> {
  const dir = path.join(root(), projectId);
  const manifest = await readJson<{ records?: LineRecord[] }>(path.join(dir, "manifest.json"));
  if (!manifest?.records) return null;
  const mixes: Record<string, string> = {};
  for (const name of ["dialogue", "effects", "effects-clean", "complete", "complete-v2", "complete-v3", "complete-v3-speech", "complete-v4", "complete-v5", "complete-v6", "complete-v7", "complete-v71", "dialogue-v71", "music-v71", "effects-v71", "ambience-v71", "opening", "brand", "previous-complete", "heels-only", "opening-heels", "opening-compare", "opening-phone", "phone-v2", "punchline-v2", "atelier-transition", "music-v2", "music-v3", "music-v4"]) {
    const mp3 = path.join(dir, `${name}.mp3`);
    const wav = path.join(dir, `${name}.wav`);
    if (await stat(mp3).then((info) => info.isFile()).catch(() => false)) mixes[name] = mp3;
    else if (await stat(wav).then((info) => info.isFile()).catch(() => false)) mixes[name] = wav;
  }
  const revisionFile = await readJson<{ records?: LineRecord[] }>(path.join(dir, "manifest-audio-v2.json"));
  const performanceFile = await readJson<{ records?: LineRecord[] }>(path.join(dir, "manifest-audio-v3.json"));
  const wireFile = await readJson<{ records?: LineRecord[] }>(path.join(dir, "manifest-audio-v4.json"));
  return { records: manifest.records, mixes, revision: revisionFile?.records ?? [], performance: performanceFile?.records ?? [], wire: wireFile?.records ?? [] };
}

const APPROVED_REVISION = [
  { speakerId: "rasta", lineId: "twenty", text: "TWINTIG?! Brother, ik mag er maar vijf!" },
  { speakerId: "cheff", lineId: "added-cheff", text: "Mon dieu… laat die boompjes maar zien!" },
  { speakerId: "sergio", lineId: "no", text: "Nee, broer… gaan we níééét doen." },
] as const;

function sameSpoken(left: string, right: string): boolean {
  return left.replace(/\.+$/u, "").trim() === right.replace(/\.+$/u, "").trim();
}

function approvedRevisionProject(message: string, project: SpeechProject): SpeechProject | null {
  const revision = preparedSpeechRevision(project, message);
  if (!revision || revision.lines.length !== APPROVED_REVISION.length) return null;
  const lines = APPROVED_REVISION.flatMap((expected) => {
    const line = revision.lines.find((item) => item.speakerId === expected.speakerId && sameSpoken(item.text, expected.text));
    return line ? [{ ...line, lineId: expected.lineId, text: expected.text }] : [];
  });
  if (lines.length !== APPROVED_REVISION.length) return null;
  return { ...revision, ceilingUsd: 0.05, liveApproved: false, versionId: "audio-v2", lines };
}

async function sendRevisionSpeech(project: SpeechProject): Promise<{ sent: boolean; providerCalls: number; records: LineRecord[]; spent: number }> {
  const orders = buildSpeechOrders(project);
  const quote = quoteSpeechOrders(orders, 0.05);
  if (orders.length !== 3 || !quote.withinCeiling || quote.costUsd > 0.05) {
    return { sent: false, providerCalls: 0, records: [], spent: 0 };
  }
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) return { sent: false, providerCalls: 0, records: [], spent: 0 };
  const dir = path.join(root(), project.projectId);
  const claimDir = path.join(process.cwd(), ".local-media", "orders", "speech", project.projectId, "audio-v2");
  await mkdir(dir, { recursive: true });
  await mkdir(claimDir, { recursive: true });
  const lockPath = path.join(claimDir, "batch.lock");
  try {
    const handle = await open(lockPath, "wx");
    await handle.writeFile(JSON.stringify({ status: "running", at: new Date().toISOString() }));
    await handle.close();
  } catch {
    const existing = await readJson<{ status?: string; at?: string }>(lockPath);
    const saved = await readJson<{ records?: LineRecord[]; calls?: number }>(path.join(dir, "manifest-audio-v2.json"));
    const finished = saved?.records?.filter((record) => record.status === "COMPLETED").length === orders.length;
    if (finished && saved?.records) return { sent: true, providerCalls: 0, records: saved.records, spent: saved.records.reduce((sum, record) => sum + record.costUsd, 0) };
    const age = existing?.at ? Date.now() - Date.parse(existing.at) : 0;
    if (existing?.status === "running" && age < 180000) return { sent: false, providerCalls: 0, records: saved?.records ?? [], spent: 0 };
  }
  const records: LineRecord[] = [];
  let spent = 0;
  let calls = 0;
  let stopped = false;
  try {
    for (const order of orders) {
      const voiceId = voiceIdFor(order);
      const claimFile = path.join(claimDir, `${lineKey(order, voiceId ?? "none")}.json`);
      const audioFile = path.join(dir, `v2-${order.lineId}-${lineKey(order, voiceId ?? "none")}.mp3`);
      const previous = await readJson<LineRecord>(claimFile);
      if (previous?.status === "FAILED" || previous?.status === "SUBMITTED") {
        records.push(previous);
        stopped = true;
        break;
      }
      const previousFile = previous?.file ? await stat(previous.file).catch(() => null) : null;
      const previousMeasure = previousFile?.isFile() && previous?.file ? measure(previous.file) : null;
      if (previous?.status === "COMPLETED" && previousMeasure) {
        spent += previous.costUsd;
        records.push({ ...previous, reused: true, ...silenceFields(previousMeasure) });
        continue;
      }
      if (!voiceId || spent + order.costUsd > 0.05) {
        stopped = true;
        records.push({ ...blank(order, voiceId), status: "BLOCKED" });
        break;
      }
      const draft: LineRecord = { ...blank(order, voiceId), status: "SUBMITTED", attempt: 1 };
      try {
        const handle = await open(claimFile, "wx");
        await handle.writeFile(JSON.stringify(draft));
        await handle.close();
      } catch {
        records.push({ ...draft, status: "FAILED" });
        stopped = true;
        break;
      }
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
        method: "POST",
        headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify(speechRequestBody(order, voiceId)),
      });
      calls += 1;
      const providerRef = response.headers.get("request-id");
      const bytes = Buffer.from(await response.arrayBuffer());
      if (!response.ok || !providerRef || bytes.length < 1500) {
        const failed = { ...draft, status: "FAILED", providerRef, attempt: 1 };
        await writeFile(claimFile, JSON.stringify(failed));
        records.push(failed);
        stopped = true;
        break;
      }
      await writeFile(audioFile, bytes);
      const taken = measure(audioFile);
      if (!taken) {
        const failed = { ...draft, status: "FAILED", providerRef, file: audioFile, costUsd: order.costUsd, attempt: 1 };
        await writeFile(claimFile, JSON.stringify(failed));
        records.push(failed);
        stopped = true;
        break;
      }
      const record: LineRecord = { ...draft, status: "COMPLETED", providerRef, file: audioFile, costUsd: order.costUsd, reused: false, attempt: 1, ...silenceFields(taken) };
      await writeFile(claimFile, JSON.stringify(record));
      spent += order.costUsd;
      records.push(record);
    }
    await writeFile(path.join(dir, "manifest-audio-v2.json"), JSON.stringify({ projectId: project.projectId, versionId: "audio-v2", records, calls, spent, stopped, at: new Date().toISOString() }));
  } finally {
    await writeFile(lockPath, JSON.stringify({ status: stopped ? "failed" : "done", at: new Date().toISOString() })).catch(() => undefined);
  }
  const complete = records.length === orders.length && records.every((record) => record.status === "COMPLETED");
  return { sent: complete, providerCalls: calls, records, spent };
}

export async function runApprovedSpeechRevision(
  email: string,
  input: { confirmed?: boolean; projectId?: string; message?: string }
): Promise<{ status: number; body: Record<string, unknown> }> {
  let localDatabase = true;
  try {
    assertLocalTestDatabase();
  } catch {
    localDatabase = false;
  }
  const localOwner = localDatabase && localCreativeFixtureEnabled() && email === LOCAL_TEST_CUSTOMER_EMAIL;
  const project = input.projectId ? speechProjectById(input.projectId) : null;
  if (!localOwner || !project) {
    return { status: 403, body: { ok: false, sent: false, providerCalls: 0, code: "NOT_YOUR_PROJECT", message: "Dit project hoort bij een ander account. Er is niets besteld." } };
  }
  const revision = input.message ? approvedRevisionProject(input.message, project) : null;
  if (!revision) {
    return { status: 409, body: { ok: false, sent: false, providerCalls: 0, code: "REVISION_MISMATCH", message: "De tekst wijkt af van de drie goedgekeurde regels. Er is niets besteld." } };
  }
  const quote = quoteSpeechOrders(buildSpeechOrders(revision), 0.05);
  if (!input.confirmed) {
    return { status: 200, body: { ok: true, sent: false, providerCalls: 0, orderStatus: "AWAITING_APPROVAL", costUsd: quote.costUsd, ceilingUsd: 0.05, withinCeiling: quote.withinCeiling, lineCount: 3, message: "De drie regels zijn gecontroleerd. Er is nog niets besteld." } };
  }
  if (!quote.withinCeiling || quote.costUsd > 0.05) {
    return { status: 409, body: { ok: false, sent: false, providerCalls: 0, code: "CEILING", costUsd: quote.costUsd, message: "De raming zit boven het maximum. Er is niets besteld." } };
  }
  const sent = await sendRevisionSpeech(revision);
  return {
    status: sent.sent ? 200 : 502,
    body: {
      ok: sent.sent,
      sent: sent.sent,
      providerCalls: sent.providerCalls,
      orderStatus: sent.sent ? "COMPLETED" : "FAILED",
      costUsd: quote.costUsd,
      spentUsd: Math.round(sent.spent * 10000) / 10000,
      ceilingUsd: 0.05,
      lineCount: sent.records.length,
      records: sent.records.map((record) => ({ lineId: record.lineId, speakerName: record.speakerName, text: record.text, status: record.status, reused: record.reused, costUsd: record.costUsd, durationSeconds: record.durationSeconds })),
      message: sent.sent ? "De drie stemregels zijn opgenomen. Er is niet opnieuw besteld voor regels die al klaarstonden." : "De opdracht is gestopt. Er is geen tweede betaalde poging gedaan.",
    },
  };
}

const PERFORMANCE_LINES = [
  { speakerId: "cheff", text: "Mon dieu… laat maar zien die boompjes dan!" },
  { speakerId: "rasta", text: "TWINTIG?! Brother, ik mag er maar vijf!" },
  { speakerId: "sergio", text: "Nee, broer… gaan we níééét doen." },
] as const;

function performanceKey(order: SpeechOrder, voiceId: string): string {
  return createHash("sha256")
    .update([order.projectId, "audio-v3", order.lineId, order.sentText, voiceId, order.modelId, String(order.stability), String(order.style)].join("|"))
    .digest("hex")
    .slice(0, 20);
}

async function sendPerformanceSpeech(project: SpeechProject): Promise<{ sent: boolean; providerCalls: number; records: LineRecord[]; spent: number }> {
  const orders = buildSpeechOrders(project);
  const quote = quoteSpeechOrders(orders, 0.05);
  const matches = PERFORMANCE_LINES.every((expected) => orders.some((order) => order.speakerId === expected.speakerId && sameSpoken(order.text, expected.text)));
  if (orders.length !== 3 || !matches || !quote.withinCeiling || quote.costUsd > 0.05) {
    return { sent: false, providerCalls: 0, records: [], spent: 0 };
  }
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) return { sent: false, providerCalls: 0, records: [], spent: 0 };
  const dir = path.join(root(), project.projectId);
  const claimDir = path.join(process.cwd(), ".local-media", "orders", "speech", project.projectId, "audio-v3");
  await mkdir(dir, { recursive: true });
  await mkdir(claimDir, { recursive: true });
  const lockPath = path.join(claimDir, "batch.lock");
  try {
    const handle = await open(lockPath, "wx");
    await handle.writeFile(JSON.stringify({ status: "running", at: new Date().toISOString() }));
    await handle.close();
  } catch {
    const saved = await readJson<{ records?: LineRecord[] }>(path.join(dir, "manifest-audio-v3.json"));
    const finished = saved?.records?.filter((record) => record.status === "COMPLETED").length === orders.length;
    if (finished && saved?.records) return { sent: true, providerCalls: 0, records: saved.records, spent: saved.records.reduce((sum, record) => sum + record.costUsd, 0) };
    return { sent: false, providerCalls: 0, records: saved?.records ?? [], spent: 0 };
  }
  const records: LineRecord[] = [];
  let spent = 0;
  let calls = 0;
  let stopped = false;
  try {
    for (const order of orders) {
      const voiceId = voiceIdFor(order);
      const claimFile = path.join(claimDir, `${performanceKey(order, voiceId ?? "none")}.json`);
      const audioFile = path.join(dir, `v3-${order.lineId}-${performanceKey(order, voiceId ?? "none")}.mp3`);
      const previous = await readJson<LineRecord>(claimFile);
      if (previous?.status === "FAILED" || previous?.status === "SUBMITTED") {
        records.push(previous);
        stopped = true;
        break;
      }
      if (previous?.status === "COMPLETED" && previous.file && await stat(previous.file).then((info) => info.isFile()).catch(() => false)) {
        spent += previous.costUsd;
        records.push({ ...previous, reused: true });
        continue;
      }
      if (!voiceId || spent + order.costUsd > 0.05) {
        stopped = true;
        records.push({ ...blank(order, voiceId), status: "BLOCKED" });
        break;
      }
      const draft: LineRecord = { ...blank(order, voiceId), status: "SUBMITTED", attempt: 1 };
      try {
        const handle = await open(claimFile, "wx");
        await handle.writeFile(JSON.stringify(draft));
        await handle.close();
      } catch {
        records.push({ ...draft, status: "FAILED" });
        stopped = true;
        break;
      }
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
        method: "POST",
        headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify(speechRequestBody(order, voiceId)),
      });
      calls += 1;
      const providerRef = response.headers.get("request-id");
      const bytes = Buffer.from(await response.arrayBuffer());
      if (!response.ok || !providerRef || bytes.length < 1500) {
        const failed = { ...draft, status: "FAILED" as const, providerRef, attempt: 1 };
        await writeFile(claimFile, JSON.stringify(failed));
        records.push(failed);
        stopped = true;
        break;
      }
      await writeFile(audioFile, bytes);
      const taken = measure(audioFile);
      if (!taken) {
        const failed = { ...draft, status: "FAILED" as const, providerRef, file: audioFile, costUsd: order.costUsd, attempt: 1 };
        await writeFile(claimFile, JSON.stringify(failed));
        records.push(failed);
        stopped = true;
        break;
      }
      const record: LineRecord = { ...draft, status: "COMPLETED", providerRef, file: audioFile, costUsd: order.costUsd, reused: false, attempt: 1, ...silenceFields(taken) };
      await writeFile(claimFile, JSON.stringify(record));
      spent += order.costUsd;
      records.push(record);
    }
    await writeFile(path.join(dir, "manifest-audio-v3.json"), JSON.stringify({ projectId: project.projectId, versionId: "audio-v3", records, calls, spent, stopped, at: new Date().toISOString() }));
  } finally {
    await writeFile(lockPath, JSON.stringify({ status: stopped ? "failed" : "done", at: new Date().toISOString() })).catch(() => undefined);
  }
  const complete = records.length === orders.length && records.every((record) => record.status === "COMPLETED");
  return { sent: complete, providerCalls: calls, records, spent };
}

export async function runPerformanceSpeech(
  email: string,
  input: { confirmed?: boolean; projectId?: string; message?: string }
): Promise<{ status: number; body: Record<string, unknown> }> {
  let localDatabase = true;
  try {
    assertLocalTestDatabase();
  } catch {
    localDatabase = false;
  }
  const localOwner = localDatabase && localCreativeFixtureEnabled() && email === LOCAL_TEST_CUSTOMER_EMAIL;
  const project = input.projectId ? speechProjectById(input.projectId) : null;
  if (!localOwner || !project || !input.message) {
    return { status: 403, body: { ok: false, sent: false, providerCalls: 0, code: "NOT_YOUR_PROJECT", message: "Dit project hoort bij een ander account. Er is niets besteld." } };
  }
  const prepared = performanceRevision(project, input.message, workingAudioContext(project));
  const matches = Boolean(prepared && PERFORMANCE_LINES.every((expected) => prepared.takes.some((take) => take.speakerId === expected.speakerId && sameSpoken(take.text, expected.text))));
  if (!prepared || !matches || !performanceMaySend({ confirmed: input.confirmed === true, lineCount: prepared.lineCount, costUsd: prepared.costUsd, ceilingUsd: prepared.ceilingUsd })) {
    return { status: input.confirmed ? 409 : 200, body: { ok: false, sent: false, providerCalls: 0, code: input.confirmed ? "REVISION_MISMATCH" : "NOT_CONFIRMED", costUsd: prepared?.costUsd ?? 0, message: "Deze correctie is nog niet bevestigd. Er is niets besteld." } };
  }
  const sent = await sendPerformanceSpeech(prepared.project);
  return {
    status: sent.sent ? 200 : 502,
    body: { ok: sent.sent, sent: sent.sent, providerCalls: sent.providerCalls, spentUsd: Math.round(sent.spent * 10000) / 10000, message: sent.sent ? "De drie correcties zijn opgenomen." : "De opdracht is gestopt. Er is geen tweede betaalde poging gedaan." },
  };
}

const PHASE_CEILING_USD = 0.8;
const WIRE_LINES = [
  { speakerId: "designer", text: "En ik draai ze allemaal zelf… heb er nét nog eentje gedraaid." },
  { speakerId: "rasta", text: "Ja, maar ik kan óók zelf draaien, hoor!" },
] as const;

function phaseLedgerPath(): string {
  return path.join(process.cwd(), ".local-media", "orders", "phase-51f15.json");
}

async function phaseSpent(): Promise<number> {
  const saved = await readJson<{ spentUsd?: number }>(phaseLedgerPath());
  return Math.round((saved?.spentUsd ?? 0) * 10000) / 10000;
}

async function recordPhaseSpend(costUsd: number, kind: string): Promise<number> {
  const saved = await readJson<{ spentUsd?: number; entries?: Array<{ kind: string; costUsd: number; at: string }> }>(phaseLedgerPath()) ?? {};
  const spentUsd = Math.round(((saved.spentUsd ?? 0) + costUsd) * 10000) / 10000;
  await mkdir(path.dirname(phaseLedgerPath()), { recursive: true });
  await writeFile(phaseLedgerPath(), JSON.stringify({
    ceilingUsd: PHASE_CEILING_USD,
    spentUsd,
    entries: [...(saved.entries ?? []), { kind, costUsd, at: new Date().toISOString() }],
  }));
  return spentUsd;
}

function wireKey(order: SpeechOrder, voiceId: string): string {
  return createHash("sha256")
    .update([order.projectId, "audio-v4", order.lineId, order.sentText, voiceId, order.modelId, String(order.stability), String(order.style)].join("|"))
    .digest("hex")
    .slice(0, 20);
}

async function sendWireSpeech(project: SpeechProject): Promise<{ sent: boolean; providerCalls: number; records: LineRecord[]; spent: number }> {
  const orders = buildSpeechOrders(project);
  const quote = quoteSpeechOrders(orders, project.ceilingUsd);
  const matches = orders.length === 2 && WIRE_LINES.every((expected) => orders.some((order) => order.speakerId === expected.speakerId && sameSpoken(order.text, expected.text)));
  if (!matches || !quote.withinCeiling || quote.costUsd <= 0 || quote.costUsd > 0.02) {
    return { sent: false, providerCalls: 0, records: [], spent: 0 };
  }
  if ((await phaseSpent()) + quote.costUsd > PHASE_CEILING_USD) {
    return { sent: false, providerCalls: 0, records: [], spent: 0 };
  }
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) return { sent: false, providerCalls: 0, records: [], spent: 0 };
  const dir = path.join(root(), project.projectId);
  const claimDir = path.join(process.cwd(), ".local-media", "orders", "speech", project.projectId, "audio-v4");
  await mkdir(dir, { recursive: true });
  await mkdir(claimDir, { recursive: true });
  const lockPath = path.join(claimDir, "batch.lock");
  try {
    const handle = await open(lockPath, "wx");
    await handle.writeFile(JSON.stringify({ status: "running", at: new Date().toISOString() }));
    await handle.close();
  } catch {
    const saved = await readJson<{ records?: LineRecord[] }>(path.join(dir, "manifest-audio-v4.json"));
    const finished = saved?.records?.filter((record) => record.status === "COMPLETED").length === orders.length;
    if (finished && saved?.records) return { sent: true, providerCalls: 0, records: saved.records, spent: saved.records.reduce((sum, record) => sum + record.costUsd, 0) };
    return { sent: false, providerCalls: 0, records: saved?.records ?? [], spent: 0 };
  }
  const records: LineRecord[] = [];
  let spent = 0;
  let calls = 0;
  let stopped = false;
  try {
    for (const order of orders) {
      const voiceId = voiceIdFor(order);
      const claimFile = path.join(claimDir, `${wireKey(order, voiceId ?? "none")}.json`);
      const audioFile = path.join(dir, `v4-${order.lineId}-${wireKey(order, voiceId ?? "none")}.mp3`);
      const previous = await readJson<LineRecord>(claimFile);
      if (previous?.status === "FAILED" || previous?.status === "SUBMITTED") {
        records.push(previous);
        stopped = true;
        break;
      }
      if (previous?.status === "COMPLETED" && previous.file && await stat(previous.file).then((info) => info.isFile()).catch(() => false)) {
        spent += previous.costUsd;
        records.push({ ...previous, reused: true });
        continue;
      }
      if (!voiceId || (await phaseSpent()) + order.costUsd > PHASE_CEILING_USD || spent + order.costUsd > 0.02) {
        stopped = true;
        records.push({ ...blank(order, voiceId), status: "BLOCKED" });
        break;
      }
      const draft: LineRecord = { ...blank(order, voiceId), status: "SUBMITTED", attempt: 1 };
      try {
        const handle = await open(claimFile, "wx");
        await handle.writeFile(JSON.stringify(draft));
        await handle.close();
      } catch {
        records.push({ ...draft, status: "FAILED" });
        stopped = true;
        break;
      }
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
        method: "POST",
        headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify(speechRequestBody(order, voiceId)),
      });
      calls += 1;
      const providerRef = response.headers.get("request-id");
      const bytes = Buffer.from(await response.arrayBuffer());
      if (!response.ok || !providerRef || bytes.length < 1500) {
        const failed = { ...draft, status: "FAILED" as const, providerRef, attempt: 1 };
        await writeFile(claimFile, JSON.stringify(failed));
        records.push(failed);
        stopped = true;
        break;
      }
      await writeFile(audioFile, bytes);
      const taken = measure(audioFile);
      if (!taken) {
        const failed = { ...draft, status: "FAILED" as const, providerRef, file: audioFile, costUsd: order.costUsd, attempt: 1 };
        await writeFile(claimFile, JSON.stringify(failed));
        records.push(failed);
        stopped = true;
        break;
      }
      const record: LineRecord = { ...draft, status: "COMPLETED", providerRef, file: audioFile, costUsd: order.costUsd, reused: false, attempt: 1, ...silenceFields(taken) };
      await writeFile(claimFile, JSON.stringify(record));
      await recordPhaseSpend(order.costUsd, `speech:${order.lineId}`);
      spent += order.costUsd;
      records.push(record);
    }
    await writeFile(path.join(dir, "manifest-audio-v4.json"), JSON.stringify({ projectId: project.projectId, versionId: "audio-v4", records, calls, spent, stopped, at: new Date().toISOString() }));
  } finally {
    await writeFile(lockPath, JSON.stringify({ status: stopped ? "failed" : "done", at: new Date().toISOString() })).catch(() => undefined);
  }
  const complete = records.length === orders.length && records.every((record) => record.status === "COMPLETED");
  return { sent: complete, providerCalls: calls, records, spent };
}

export async function runWireSpeech(
  email: string,
  input: { confirmed?: boolean; projectId?: string; message?: string }
): Promise<{ status: number; body: Record<string, unknown> }> {
  let localDatabase = true;
  try {
    assertLocalTestDatabase();
  } catch {
    localDatabase = false;
  }
  const localOwner = localDatabase && localCreativeFixtureEnabled() && email === LOCAL_TEST_CUSTOMER_EMAIL;
  const project = input.projectId ? speechProjectById(input.projectId) : null;
  if (!localOwner || !project || project.projectId !== "local-episode-onder-de-lampen" || !input.message) {
    return { status: 403, body: { ok: false, sent: false, providerCalls: 0, code: "NOT_YOUR_PROJECT", message: "Dit project hoort bij een ander account. Er is niets besteld." } };
  }
  const prepared = wireSpeechProject(input.message, project);
  const orders = prepared ? buildSpeechOrders(prepared) : [];
  const quote = prepared ? quoteSpeechOrders(orders, prepared.ceilingUsd) : null;
  const matches = Boolean(prepared && orders.length === 2 && WIRE_LINES.every((expected) => orders.some((order) => order.speakerId === expected.speakerId && sameSpoken(order.text, expected.text))));
  if (!prepared || !matches || !quote || input.confirmed !== true || !quote.withinCeiling) {
    return { status: input.confirmed ? 409 : 200, body: { ok: false, sent: false, providerCalls: 0, code: input.confirmed ? "REVISION_MISMATCH" : "NOT_CONFIRMED", costUsd: quote?.costUsd ?? 0, message: "Deze twee regels zijn nog niet bevestigd. Er is niets besteld." } };
  }
  const sent = await sendWireSpeech(prepared);
  return {
    status: sent.sent ? 200 : 502,
    body: { ok: sent.sent, sent: sent.sent, providerCalls: sent.providerCalls, spentUsd: Math.round(sent.spent * 10000) / 10000, phaseSpentUsd: await phaseSpent(), message: sent.sent ? "De twee extra regels zijn opgenomen." : "De opdracht is gestopt. Er is geen tweede betaalde poging gedaan." },
  };
}

export async function runCustomerSpeechOrder(
  email: string,
  input: { confirmed?: boolean; simulate?: boolean; projectId?: string }
): Promise<{ status: number; body: Record<string, unknown> }> {
  let localDatabase = true;
  try {
    assertLocalTestDatabase();
  } catch {
    localDatabase = false;
  }
  const localOwner = localDatabase && localCreativeFixtureEnabled() && email === LOCAL_TEST_CUSTOMER_EMAIL;
  const project = input.projectId ? speechProjectById(input.projectId) : null;
  if (!project) return { status: 404, body: { ok: false, code: "PROJECT_REQUIRED", sent: false, providerCalls: 0 } };
  const orders = buildSpeechOrders(project);
  const quote = quoteSpeechOrders(orders, project.ceilingUsd);
  const confirmed = input.confirmed === true;
  const shared = {
    localOwner,
    approved: confirmed,
    execute: confirmed,
    adapter: input.simulate === true ? "simulated" as const : "live" as const,
    costUsd: quote.costUsd,
    ceilingUsd: project.ceilingUsd,
    lineCount: orders.length,
    scopeApproved: project.liveApproved,
  };
  if (!localOwner || !confirmed || input.simulate === true || !quote.withinCeiling || !project.liveApproved) {
    return decideSpeechOrder(shared);
  }
  const sent = await sendProjectSpeech(project.projectId);
  const decision = decideSpeechOrder({ ...shared, send: () => sent });
  decision.body.records = sent.records.map((record) => ({
    lineId: record.lineId,
    speakerName: record.speakerName,
    voiceName: record.voiceName,
    modelId: record.modelId,
    status: record.status,
    reused: record.reused,
    costUsd: record.costUsd,
    durationSeconds: record.durationSeconds,
    providerRef: record.providerRef,
  }));
  decision.body.providerCalls = sent.providerCalls;
  return decision;
}
