/**
 * FASE 5.15C: lipsync only the Rasta shots that need a new mouth for variant E.
 * Reuses successful tasks. Does not regenerate motion.
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { uploadPublicBlob } from "../src/lib/vercel-blob-config";
import { viduLipsyncQuote } from "../src/lib/studio-2-vidu-quote";

function loadEnv(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!process.env[key]) process.env[key] = value;
  }
}

const root = resolve(import.meta.dirname, "..");
loadEnv(resolve(root, ".env"));
loadEnv(resolve(root, ".env.local"));

const BUDGET_USD = 2;
const dir = resolve(root, ".local-media/fase515/lipsync-e");
const ledgerPath = resolve(root, ".local-media/fase515/ledger.json");
const lipsyncLedgerPath = resolve(root, ".local-media/fase515/lipsync-ledger.json");
const COMEDY = "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9";
const LAMP = resolve(root, ".local-media/orders/approved-opening/prod-51f30");

type Job = {
  id: string;
  video: string;
  audio: string;
  refPhoto?: string;
};

const JOBS: Job[] = [
  { id: "ep1-opening", video: `${COMEDY}/lipsync/rasta-opening-4f13-source.mp4`, audio: resolve(root, ".local-media/fase515/listen-e/ep1-opening.mp3") },
  { id: "ep1-grown", video: `${COMEDY}/lipsync/rasta-grown-source.mp4`, audio: resolve(root, ".local-media/fase515/listen-e/ep1-grown.mp3") },
  { id: "ep1-tomatoes", video: `${COMEDY}/lipsync/rasta-tomatoes-source.mp4`, audio: resolve(root, ".local-media/fase515/listen-e/ep1-tomatoes.mp3") },
  { id: "ep1-broer", video: `${COMEDY}/lipsync/rasta-broer-source.mp4`, audio: resolve(root, ".local-media/fase515/listen-e/ep1-broer.mp3") },
  { id: "ep2-count", video: `${LAMP}/rasta-count/clip.mp4`, audio: resolve(root, ".local-media/fase515/listen-e/ep2-count.mp3") },
  { id: "ep2-twenty", video: `${LAMP}/twenty-shock-safe/clip.mp4`, audio: resolve(root, ".local-media/fase515/listen-e/ep2-twenty.mp3") },
  { id: "ep2-same", video: `${LAMP}/same-speak/clip.mp4`, audio: resolve(root, ".local-media/fase515/listen-e/ep2-same.mp3") },
  { id: "ep2-bow", video: resolve(root, ".local-media/fase515/qc-src/ep2-bow-group-full.mp4"), audio: resolve(root, ".local-media/fase515/listen-e/ep2-bow.mp3"), refPhoto: resolve(root, ".local-media/fase515/qc-src/rasta-bow-face.jpg") },
  { id: "ep3-rasta", video: resolve(root, ".local-media/fase515/ep3-src/ep3-rasta-motion.mp4"), audio: resolve(root, ".local-media/fase515/listen-e/ep3-kerstballen.mp3") },
  { id: "ep3-rasta-twenty", video: resolve(root, ".local-media/fase515/ep3-src/ep3-rasta-twenty-motion.mp4"), audio: resolve(root, ".local-media/fase515/listen-e/ep3-twintig.mp3") },
];

type LipsyncJob = {
  id: string;
  state: string;
  taskId?: string;
  credits?: number | null;
  usd?: number;
  videoUrl?: string;
  audioUrl?: string;
  resultUrl?: string;
  file?: string;
  at: string;
  error?: string;
};

type LipsyncLedger = { jobs: LipsyncJob[]; spentUsd: number };

function duration(file: string): number {
  return Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" }).trim());
}

function pack(video: string, audio: string, out: string): number {
  const audioSeconds = duration(audio);
  const videoSeconds = duration(video);
  const pad = Math.max(0, audioSeconds - videoSeconds + 0.2);
  const length = pad > 0 ? audioSeconds + 0.2 : Math.min(videoSeconds, Math.max(audioSeconds + 0.25, videoSeconds));
  const vf = pad > 0 ? `tpad=stop_mode=clone:stop_duration=${pad.toFixed(2)},format=yuv420p` : "format=yuv420p";
  execFileSync("ffmpeg", ["-y", "-i", video, "-t", length.toFixed(2), "-an", "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], { stdio: "ignore" });
  return duration(out);
}

async function vidu(method: string, urlPath: string, body?: unknown) {
  const key = process.env.VIDU_API_KEY?.trim();
  if (!key) throw new Error("VIDU_API_KEY missing");
  const base = (process.env.VIDU_BASE_URL || "https://api.vidu.com").replace(/\/$/, "");
  const response = await fetch(`${base}${urlPath}`, {
    method,
    headers: {
      Authorization: `Token ${key}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: response.ok, status: response.status, json };
}

function creationUrl(json: Record<string, unknown>): string | null {
  const creations = json.creations;
  if (!Array.isArray(creations) || !creations[0] || typeof creations[0] !== "object") return null;
  const url = (creations[0] as { url?: string }).url;
  return typeof url === "string" && url.startsWith("http") ? url : null;
}

function readSpeechSpent(): number {
  const ledger = JSON.parse(readFileSync(ledgerPath, "utf8")) as { conservativeSpentUsd?: number; spentUsd?: number };
  return ledger.conservativeSpentUsd ?? ledger.spentUsd ?? 0;
}

function readLipsyncLedger(): LipsyncLedger {
  if (!existsSync(lipsyncLedgerPath)) return { jobs: [], spentUsd: 0 };
  return JSON.parse(readFileSync(lipsyncLedgerPath, "utf8")) as LipsyncLedger;
}

async function main() {
  mkdirSync(dir, { recursive: true });
  const only = process.argv[2];
  const jobs = only ? JOBS.filter((job) => job.id === only) : JOBS;
  if (!jobs.length) throw new Error("lipsync id");
  const lipsyncLedger = readLipsyncLedger();
  const results = [];

  for (const job of jobs) {
    const videoFile = resolve(dir, `${job.id}.mp4`);
    const existing = lipsyncLedger.jobs.find((row) => row.id === job.id);
    if (existing?.state === "success" && existsSync(videoFile)) {
      results.push({ id: job.id, called: false, state: "success", usd: existing.usd ?? 0 });
      continue;
    }
    if (!existsSync(job.video) || !existsSync(job.audio)) throw new Error(`MISSING_SOURCE:${job.id}`);
    const packed = resolve(dir, `${job.id}-source.mp4`);
    const seconds = existing?.taskId ? duration(packed) : pack(job.video, job.audio, packed);
    const quote = viduLipsyncQuote(seconds);
    const spent = readSpeechSpent() + lipsyncLedger.spentUsd;
    if (!existing?.taskId && spent + quote.usd > BUDGET_USD) throw new Error(`BUDGET_STOP ${spent.toFixed(4)}`);

    let taskId = existing?.taskId ?? "";
    let credits = existing?.credits ?? null;
    if (!taskId) {
      const videoUpload = await uploadPublicBlob({
        pathname: `studio/fase515/${job.id}-source.mp4`,
        body: readFileSync(packed),
        contentType: "video/mp4",
        addRandomSuffix: true,
        context: { uploadTarget: "fase515-lipsync", provider: "vidu", projectId: "fase515" },
      });
      const audioUpload = await uploadPublicBlob({
        pathname: `studio/fase515/${job.id}-speech.mp3`,
        body: readFileSync(job.audio),
        contentType: "audio/mpeg",
        addRandomSuffix: true,
        context: { uploadTarget: "fase515-lipsync", provider: "vidu", projectId: "fase515" },
      });
      let refUrl: string | undefined;
      if (job.refPhoto && existsSync(job.refPhoto)) {
        const refUpload = await uploadPublicBlob({
          pathname: `studio/fase515/${job.id}-face.jpg`,
          body: readFileSync(job.refPhoto),
          contentType: "image/jpeg",
          addRandomSuffix: true,
          context: { uploadTarget: "fase515-lipsync", provider: "vidu", projectId: "fase515" },
        });
        refUrl = refUpload.url;
      }
      const created = await vidu("POST", "/ent/v2/lip-sync", {
        video_url: videoUpload.url,
        audio_url: audioUpload.url,
        ...(refUrl ? { ref_photo_url: refUrl } : {}),
      });
      if (!created.ok || typeof created.json.task_id !== "string") {
        const message = typeof created.json.message === "string" ? created.json.message : `HTTP ${created.status}`;
        lipsyncLedger.jobs = lipsyncLedger.jobs.filter((row) => row.id !== job.id);
        lipsyncLedger.jobs.push({ id: job.id, state: "failed", error: message, at: new Date().toISOString() });
        writeFileSync(lipsyncLedgerPath, JSON.stringify(lipsyncLedger, null, 2));
        throw new Error(`${job.id} ${message}`);
      }
      taskId = created.json.task_id;
      credits = typeof created.json.credits === "number" ? created.json.credits : quote.credits;
      lipsyncLedger.jobs = lipsyncLedger.jobs.filter((row) => row.id !== job.id);
      lipsyncLedger.jobs.push({
        id: job.id,
        state: "created",
        taskId,
        credits,
        usd: Number(((credits ?? quote.credits) * 0.005).toFixed(4)),
        videoUrl: videoUpload.url,
        audioUrl: audioUpload.url,
        at: new Date().toISOString(),
      });
      lipsyncLedger.spentUsd = Number(lipsyncLedger.jobs.reduce((sum, row) => sum + (row.usd ?? 0), 0).toFixed(4));
      writeFileSync(lipsyncLedgerPath, JSON.stringify(lipsyncLedger, null, 2));
    }

    const started = Date.now();
    let state = "created";
    let url: string | null = null;
    while (Date.now() - started < 240000) {
      await new Promise((resolveWait) => setTimeout(resolveWait, 8000));
      const polled = await vidu("GET", `/ent/v2/tasks/${encodeURIComponent(taskId)}/creations`);
      state = typeof polled.json.state === "string" ? polled.json.state : state;
      if (typeof polled.json.credits === "number") credits = polled.json.credits;
      url = creationUrl(polled.json);
      if (state === "success" && url) break;
      if (state === "failed") throw new Error(`${job.id} lipsync failed`);
    }
    if (!url) throw new Error(`${job.id} lipsync timeout ${state}`);
    const video = await fetch(url);
    if (!video.ok) throw new Error(`${job.id} download HTTP ${video.status}`);
    writeFileSync(videoFile, Buffer.from(await video.arrayBuffer()));
    const usd = Number(((credits ?? quote.credits) * 0.005).toFixed(4));
    lipsyncLedger.jobs = lipsyncLedger.jobs.filter((row) => row.id !== job.id);
    lipsyncLedger.jobs.push({
      id: job.id,
      state: "success",
      taskId,
      credits,
      usd,
      resultUrl: url,
      file: videoFile,
      at: new Date().toISOString(),
    });
    lipsyncLedger.spentUsd = Number(lipsyncLedger.jobs.reduce((sum, row) => sum + (row.usd ?? 0), 0).toFixed(4));
    writeFileSync(lipsyncLedgerPath, JSON.stringify(lipsyncLedger, null, 2));
    results.push({ id: job.id, called: !existing?.taskId, state: "success", credits, usd, seconds, file: videoFile });
  }

  console.log(JSON.stringify({
    results,
    lipsyncSpentUsd: lipsyncLedger.spentUsd,
    speechSpentUsd: readSpeechSpent(),
    totalSpentUsd: Number((readSpeechSpent() + lipsyncLedger.spentUsd).toFixed(4)),
    remainingUsd: Number((BUDGET_USD - readSpeechSpent() - lipsyncLedger.spentUsd).toFixed(4)),
  }, null, 2));
}

void main();
