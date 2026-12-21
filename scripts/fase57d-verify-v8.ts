import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import { prisma } from "../src/lib/prisma";
import { readLiveProductionState } from "../src/server/studio/live-montage-job";
import { parseSilenceDetect, unexpectedSilences } from "../src/lib/studio-live-silence";
import { inspectPlateProduction } from "../src/server/studio/live-production-qc";
import { visualQcBlocksApproval } from "../src/lib/studio-live-visual-qc";
import { cascadeQc } from "../src/lib/studio-live-qc-cascade";
import { listNotifications, listSimulatedMail } from "../src/server/studio/live-notification-store";

function loadEnvFile(file: string) {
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

function run(command: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { shell: false, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += String(chunk); });
    child.stderr.on("data", (chunk) => { stderr += String(chunk); });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve(stdout || stderr) : reject(new Error(stderr || command)));
  });
}

async function download(url: string, file: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`DOWNLOAD_${res.status}_${url}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

async function rmsAt(file: string, times: number[]) {
  const raw = await new Promise<Buffer>((resolve, reject) => {
    const child = spawn("/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg", ["-i", file, "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], { stdio: ["ignore", "pipe", "pipe"] });
    const chunks: Buffer[] = [];
    child.stdout.on("data", (chunk) => chunks.push(chunk as Buffer));
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error("PCM")));
  });
  return times.map((time) => {
    const start = Math.round(time * 8000);
    const slice = raw.subarray(start * 2, (start + 800) * 2);
    let sum = 0;
    for (let i = 0; i < slice.length; i += 2) {
      const sample = slice.readInt16LE(i) / 32768;
      sum += sample * sample;
    }
    const rms = Math.sqrt(sum / Math.max(1, slice.length / 2));
    return { time, rms: Number(rms.toFixed(4)) };
  });
}

async function main() {
  loadEnvFile(".env");
  const out = "/tmp/fase57d-v8";
  mkdirSync(`${out}/frames`, { recursive: true });
  const project = await prisma.animationProject.findFirst({
    where: { id: "cmxuxj6n50001dhoi31whf53v" },
    select: { studioHandoffJson: true, renderVersions: { select: { renderVersionNumber: true }, orderBy: { renderVersionNumber: "asc" } } },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  if (!state?.fullUrl || !state.audioMasterUrl || !state.standaloneMusicUrl) throw new Error("V8_MISSING");
  await download(state.fullUrl, `${out}/full.mp4`);
  await download(state.audioMasterUrl, `${out}/audio.m4a`);
  await download(state.standaloneMusicUrl, `${out}/music.mp3`);
  if (state.sfxStemUrl) await download(state.sfxStemUrl, `${out}/sfx.m4a`);
  if (state.dialogueStemUrl) await download(state.dialogueStemUrl, `${out}/dialogue.m4a`);
  const duration = Number((await run("/opt/homebrew/bin/ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", `${out}/full.mp4`])).trim());
  const musicDuration = Number((await run("/opt/homebrew/bin/ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", `${out}/music.mp3`])).trim());
  const silenceLog = await run("/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg", ["-i", `${out}/audio.m4a`, "-af", "silencedetect=noise=-38dB:d=0.45", "-f", "null", "-"]);
  const unexpected = unexpectedSilences({
    windows: parseSilenceDetect(silenceLog),
    durationSeconds: duration,
    minDuration: 0.45,
    ignoreTailSeconds: 1.3,
    directed: [{ start: Math.max(0, duration - 1.3), end: duration, reason: "musical-fade-out" }],
  });
  for (const time of [1, 8, 13.4, 15.4, 23.3, 27.5, 30, 33, 36, 37.2]) {
    await run("/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg", ["-y", "-ss", String(time), "-i", `${out}/full.mp4`, "-frames:v", "1", `${out}/frames/t${time}.jpg`]);
  }
  const mixRms = await rmsAt(`${out}/audio.m4a`, [2, 4.2, 11.1, 13.4, 15.4, 20.2, 23.3, 27.5, 30, 33, 36.2]);
  const sfxRms = state.sfxStemUrl ? await rmsAt(`${out}/sfx.m4a`, [2, 4.2, 11.1, 13.4, 15.4, 20.2, 33]) : [];
  const musicRms = await rmsAt(`${out}/music.mp3`, [23.3, 27.5, 30, 33, 36.2, 37.6]);

  const defects = [
    { name: "t1.3.jpg", file: "/tmp/hc-fase56/ep3/t1.3.jpg", locationId: "living-room", humans: 2 },
    { name: "t1.jpg", file: "/tmp/hc-fase56/ep3/t1.jpg", locationId: "living-room", humans: 2 },
    { name: "t3.3.jpg", file: "/tmp/hc-fase56/ep3/t3.3.jpg", locationId: "living-room", humans: 1 },
    { name: "t8.jpg", file: "/tmp/hc-fase56/ep3/t8.jpg", locationId: "living-room", humans: 1 },
    { name: "t8.2.jpg", file: "/tmp/hc-fase56/ep3/t8.2.jpg", locationId: "living-room", humans: 1 },
    { name: "t12.jpg", file: "/tmp/hc-fase56/ep3/t12.jpg", locationId: "living-room", humans: 1 },
    { name: "t12.5.jpg", file: "/tmp/hc-fase56/ep3/t12.5.jpg", locationId: "living-room", humans: 1 },
    { name: "t16.jpg", file: "/tmp/hc-fase56/ep3/t16.jpg", locationId: "living-room", humans: 1 },
    { name: "t18.2.jpg", file: "/tmp/hc-fase56/ep3/t18.2.jpg", locationId: "living-room", humans: 1 },
    { name: "t21.jpg", file: "/tmp/hc-fase56/ep3/t21.jpg", locationId: "living-room", humans: 1 },
    { name: "t23.5.jpg", file: "/tmp/hc-fase56/ep3/t23.5.jpg", locationId: "product-closeup", humans: 0 },
    { name: "t28.jpg", file: "/tmp/hc-fase56/ep3/t28.jpg", locationId: "series-ending", humans: 4 },
  ];
  const started = Date.now();
  const defectRows = [];
  for (const defect of defects) {
    const result = await inspectPlateProduction({
      bytes: readFileSync(defect.file),
      shotId: defect.name,
      expectedHumans: defect.humans,
      locationId: defect.locationId,
      seriesScale: defect.humans > 0,
      expectedProductCount: defect.locationId === "living-room" ? 5 : null,
      silentCharacter: /t12|t16|t18/.test(defect.name),
    });
    const cascade = cascadeQc({ local: result.findings, allowPaid: false });
    defectRows.push({
      name: defect.name,
      fail: visualQcBlocksApproval(result.findings),
      autoApproved: cascade.autoApproved,
      needsHuman: cascade.needsHuman,
      fails: result.findings.filter((finding) => finding.verdict === "fail").map((finding) => finding.id),
      human: result.findings.filter((finding) => finding.verdict === "needs_human").map((finding) => finding.id),
    });
  }
  const independent = [
    { name: "ep1-t12", file: "/tmp/hc-fase56/ep1/t12.jpg", locationId: "outdoor-stall", humans: 3 },
    { name: "ep2-t40", file: "/tmp/hc-fase56/ep2/t40.jpg", locationId: "living-room", humans: 0 },
    { name: "v8-t36", file: `${out}/frames/t36.jpg`, locationId: "living-room", humans: 4 },
    { name: "v7-t37", file: "/tmp/fase57c-v7/frames/t37.jpg", locationId: "living-room", humans: 4 },
  ];
  const independentRows = [];
  for (const item of independent) {
    const result = await inspectPlateProduction({
      bytes: readFileSync(item.file),
      shotId: item.name,
      expectedHumans: item.humans,
      locationId: item.locationId,
      seriesScale: item.humans > 0,
      expectedProductCount: item.locationId === "living-room" ? 5 : null,
    });
    independentRows.push({
      name: item.name,
      fail: visualQcBlocksApproval(result.findings),
      fails: result.findings.filter((finding) => finding.verdict === "fail").map((finding) => finding.id),
    });
  }
  const notes = await listNotifications("cmsnergcy0000ih04f3fl6ljp");
  const mail = await listSimulatedMail("cmsnergcy0000ih04f3fl6ljp");
  const latest = notes.find((item) => item.projectId === "cmxuxj6n50001dhoi31whf53v");
  const report = {
    versions: project?.renderVersions.map((row) => row.renderVersionNumber),
    previewVersion: state.previewVersion,
    duration,
    musicDuration,
    unexpectedSilence: unexpected,
    mixRms,
    sfxRms,
    musicRms,
    qcMs: Date.now() - started,
    detectedFail: defectRows.filter((row) => row.fail).length,
    defectRows,
    independentRows,
    latestNotice: latest ? { kind: latest.kind, href: latest.href, createdAt: latest.createdAt } : null,
    latestMail: mail[0] ?? null,
    urls: {
      full: state.fullUrl,
      audio: state.audioMasterUrl,
      music: state.standaloneMusicUrl,
      sfx: state.sfxStemUrl,
      dialogue: state.dialogueStemUrl,
      commercial: state.commercialStemUrl,
      srt: state.srtUrl,
      plates: state.shots.map((shot) => shot.plateUrl),
      endPose: state.shots.find((shot) => shot.id.includes("final-pose"))?.plateUrl,
    },
    firstApproval: state.firstApproval ?? null,
    hcReserved: state.hcReserved,
    hcConsumed: state.hcConsumed,
  };
  writeFileSync(`${out}/verify.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

void main().finally(() => prisma.$disconnect());
