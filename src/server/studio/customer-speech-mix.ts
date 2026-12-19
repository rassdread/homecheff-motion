/**
 * Builds the listening previews from the separate speech files.
 * The speech files stay the editable source.
 * Effects stems stay speech-free. Historical contaminated mixes are left untouched.
 */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { LineRecord } from "@/server/studio/customer-speech-order";
import type { AudioAssetRecord, MixPlan } from "@/lib/studio-2-audio-registry";
import { preRenderDuplicateCheck } from "@/lib/studio-2-audio-duplicate-qc";

const MEDIA = process.env.HC_ACCEPTANCE_MEDIA_DIR || "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private";

const GAP: Record<string, number> = { come: 2.4, no: 1.5 };

function run(args: string[]): boolean {
  const result = spawnSync("ffmpeg", ["-y", ...args], { encoding: "utf8" });
  if (result.status !== 0) {
    const tail = (result.stderr || result.stdout || "").split("\n").slice(-12).join("\n");
    console.error(tail);
  }
  return result.status === 0;
}

async function checksum(file: string): Promise<string> {
  try {
    return createHash("sha256").update(await readFile(file)).digest("hex");
  } catch {
    return "";
  }
}

function probeDuration(file: string): number {
  const result = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" });
  const value = Number((result.stdout || "").trim());
  return Number.isFinite(value) ? value : 0;
}

export async function assembleSpeechMix(projectId: string, records: LineRecord[]): Promise<void> {
  const lines = records.filter((record) => record.status === "COMPLETED" && record.file && record.durationSeconds);
  if (!lines.length) return;
  const dir = path.join(process.cwd(), ".local-media", "speech", projectId);
  await mkdir(dir, { recursive: true });
  const silence = path.join(dir, "gap.mp3");
  run(["-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", "1", "-q:a", "9", silence]);
  const inputs: string[] = [];
  const filters: string[] = [];
  let cursor = 0;
  lines.forEach((line, index) => {
    inputs.push("-i", line.file!);
    const gap = index === lines.length - 1 ? 0 : GAP[line.lineId] ?? 0.28;
    filters.push(`[${index}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${Math.round(cursor * 1000)}|${Math.round(cursor * 1000)}[s${index}]`);
    cursor += (line.durationSeconds ?? 0) + gap;
  });
  const mix = lines.map((_, index) => `[s${index}]`).join("");
  const dialogue = path.join(dir, "dialogue.mp3");
  const dialogueOk = run([
    ...inputs,
    "-filter_complex",
    `${filters.join(";")};${mix}amix=inputs=${lines.length}:duration=longest:normalize=0,alimiter=limit=0.95[a]`,
    "-map",
    "[a]",
    "-q:a",
    "4",
    dialogue,
  ]);
  if (!dialogueOk) return;
  const first = lines[0];
  const last = lines[lines.length - 1];
  const twenty = lines.find((line) => line.lineId === "twenty");
  const come = lines.find((line) => line.lineId === "come");
  const close = lines.find((line) => line.lineId === "close");
  let speechCursor = 5.4;
  const placed = lines.map((line) => {
    const start = speechCursor;
    speechCursor += (line.durationSeconds ?? 0) + (GAP[line.lineId] ?? 0.28);
    return { ...line, start };
  });
  const twentyStart = placed.find((line) => line.lineId === "twenty")?.start ?? 12;
  const comeEnd = (placed.find((line) => line.lineId === "come")?.start ?? 20) + (come?.durationSeconds ?? 1) + 2.4;
  const closeStart = placed.find((line) => line.lineId === "close")?.start ?? speechCursor;
  const end = speechCursor + 2;
  const beds = [
    ["-i", path.join(MEDIA, "sfx-garden.mp3")],
    ["-i", path.join(MEDIA, "phase4f9/film/reggae-cc0-oga.mp3")],
    ["-i", path.join(MEDIA, "sfx-lamp-water.mp3")],
    ["-i", path.join(MEDIA, "sfx-lamp-heels.mp3")],
    ["-i", path.join(MEDIA, "sfx-lamp-door.mp3")],
  ];
  const speechInputs = lines.flatMap((line) => ["-i", line.file!]);
  const bedFilters = [
    `[0:a]aresample=44100,aformat=channel_layouts=stereo,volume=0.42,afade=t=out:st=${Math.max(0, comeEnd - 1).toFixed(2)}:d=1[garden]`,
    `[1:a]aresample=44100,aformat=channel_layouts=stereo,volume=0.2,afade=t=out:st=${Math.max(0, twentyStart - 0.2).toFixed(2)}:d=0.35[musicA]`,
    `[1:a]aresample=44100,aformat=channel_layouts=stereo,volume=0.16,adelay=${Math.round(closeStart * 1000)}|${Math.round(closeStart * 1000)},afade=t=out:st=${Math.max(0.2, end - closeStart - 0.8).toFixed(2)}:d=0.8[musicB]`,
    `[2:a]aresample=44100,aformat=channel_layouts=stereo,volume=0.38,afade=t=out:st=4.2:d=0.6[water]`,
    `[3:a]aresample=44100,aformat=channel_layouts=stereo,volume=0.22,afade=t=in:st=0:d=2.2,afade=t=out:st=5:d=0.6[heelsA]`,
    `[3:a]aresample=44100,aformat=channel_layouts=stereo,volume=0.4,adelay=${Math.round(((placed.find((line) => line.lineId === "come")?.start ?? 20) + 0.4) * 1000)}|${Math.round(((placed.find((line) => line.lineId === "come")?.start ?? 20) + 0.4) * 1000)},afade=t=out:st=2:d=0.4[heelsB]`,
    `[4:a]aresample=44100,aformat=channel_layouts=stereo,volume=0.5,adelay=${Math.round(Math.max(0, comeEnd - 0.8) * 1000)}|${Math.round(Math.max(0, comeEnd - 0.8) * 1000)}[door]`,
  ];
  const speechFilters = placed.map((line, index) => `[${5 + index}:a]aresample=44100,aformat=channel_layouts=stereo,volume=1,adelay=${Math.round(line.start * 1000)}|${Math.round(line.start * 1000)}[v${index}]`);
  const names = ["[garden]", "[musicA]", "[musicB]", "[water]", "[heelsA]", "[heelsB]", "[door]", ...placed.map((_, index) => `[v${index}]`)];
  const complete = path.join(dir, "complete.mp3");
  run([
    ...beds.flat(),
    ...speechInputs,
    "-filter_complex",
    `${bedFilters.join(";")};${speechFilters.join(";")};${names.join("")}amix=inputs=${names.length}:duration=longest:normalize=0,alimiter=limit=0.95[a]`,
    "-map",
    "[a]",
    "-t",
    end.toFixed(2),
    "-q:a",
    "4",
    complete,
  ]);
  const effectsClean = path.join(dir, "effects-clean.mp3");
  const effectBeds = bedFilters.filter((filter) => !filter.includes("[music"));
  const effectNames = ["[garden]", "[water]", "[heelsA]", "[heelsB]", "[door]"];
  run([
    ...beds.flat(),
    "-filter_complex",
    `${effectBeds.join(";")};${effectNames.join("")}amix=inputs=${effectNames.length}:duration=longest:normalize=0,alimiter=limit=0.95[a]`,
    "-map",
    "[a]",
    "-t",
    end.toFixed(2),
    "-q:a",
    "4",
    effectsClean,
  ]);
  const openingEnd = (placed[0]?.start ?? 5.4) + (first.durationSeconds ?? 2) + 0.4;
  run(["-i", complete, "-t", openingEnd.toFixed(2), "-c", "copy", path.join(dir, "opening.mp3")]);
  if (close && last) {
    const brandStart = Math.max(0, closeStart - 0.6);
    run(["-i", complete, "-ss", brandStart.toFixed(2), "-c", "copy", path.join(dir, "brand.mp3")]);
  }
  if (twenty) {
    await writeFile(path.join(dir, "timeline.json"), JSON.stringify({
      twentyStart,
      comeEnd,
      closeStart,
      end,
      lines: placed.map((line) => ({ lineId: line.lineId, start: line.start, duration: line.durationSeconds })),
    }));
  }
  const spoken = placed.map((line) => line.lineId);
  const registry: AudioAssetRecord[] = [
    {
      audioId: `${projectId}:dialogue`,
      projectId,
      customerId: "local",
      kind: "DIALOGUE",
      sourceFiles: lines.map((line) => line.file!).filter(Boolean),
      sourceVersions: lines.map((line) => line.lineId),
      spokenLineIds: spoken,
      containsMusic: false,
      containsEffects: false,
      duration: probeDuration(dialogue),
      sampleRate: 44100,
      timelineVersion: "speech-preview",
      checksum: await checksum(dialogue),
      generationMethod: "local-speech-concat",
      rightsStatus: "unverified",
    },
    {
      audioId: `${projectId}:effects-clean`,
      projectId,
      customerId: "local",
      kind: "SOUND_EFFECTS",
      sourceFiles: ["sfx-garden.mp3", "sfx-lamp-water.mp3", "sfx-lamp-heels.mp3", "sfx-lamp-door.mp3"],
      sourceVersions: ["cc0-garden", "cc0-water", "cc0-heels", "cc0-door"],
      spokenLineIds: [],
      containsMusic: false,
      containsEffects: true,
      duration: probeDuration(effectsClean),
      sampleRate: 44100,
      timelineVersion: "speech-preview",
      checksum: await checksum(effectsClean),
      generationMethod: "local-effects-mix-speech-free",
      rightsStatus: "cc0",
    },
    {
      audioId: `${projectId}:complete`,
      projectId,
      customerId: "local",
      kind: "MASTER_AUDIO",
      sourceFiles: [dialogue, effectsClean, "reggae-cc0-oga.mp3"],
      sourceVersions: ["speech-preview"],
      spokenLineIds: spoken,
      containsMusic: true,
      containsEffects: true,
      duration: probeDuration(complete),
      sampleRate: 44100,
      timelineVersion: "speech-preview",
      checksum: await checksum(complete),
      generationMethod: "local-master-mix",
      rightsStatus: "unverified",
    },
  ];
  const plan: MixPlan = {
    dialogue: registry.filter((asset) => asset.kind === "DIALOGUE"),
    music: [],
    ambience: [],
    effects: registry.filter((asset) => asset.kind === "SOUND_EFFECTS"),
    masters: [],
  };
  const qc = preRenderDuplicateCheck({
    plan,
    plannedLines: placed.map((line) => ({
      id: line.lineId,
      speakerId: line.lineId,
      start: line.start,
      end: line.start + (line.durationSeconds ?? 0),
      variantId: line.lineId,
    })),
  });
  if (qc.verdict === "FAIL") {
    throw new Error(`DUPLICATE_AUDIO_QC:${qc.reasons.join(",")}`);
  }
  await writeFile(path.join(dir, "audio-registry.json"), JSON.stringify({ projectId, assets: registry, duplicateQc: qc }, null, 2));
}
