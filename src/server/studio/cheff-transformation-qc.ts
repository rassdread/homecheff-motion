/**
 * Local QC for the 5.75C CHEFF transformation clip.
 * Frames are extracted locally. QC stays on. No paid regeneration.
 */

import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import type { PlateQcFinding } from "@/lib/studio-live-plate-qc";
import { inspectPlateProduction } from "@/server/studio/live-production-qc";

async function histogram(bytes: Buffer): Promise<number[]> {
  const raw = await sharp(bytes).resize(32, 32, { fit: "fill" }).removeAlpha().raw().toBuffer();
  const bins = new Array<number>(48).fill(0);
  for (let i = 0; i < raw.length; i += 3) {
    bins[Math.min(15, Math.floor(raw[i]! / 16))] += 1;
    bins[16 + Math.min(15, Math.floor(raw[i + 1]! / 16))] += 1;
    bins[32 + Math.min(15, Math.floor(raw[i + 2]! / 16))] += 1;
  }
  const total = raw.length / 3 || 1;
  return bins.map((value) => value / total);
}

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let left = 0;
  let right = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i]! * b[i]!;
    left += a[i]! * a[i]!;
    right += b[i]! * b[i]!;
  }
  if (!left || !right) return 0;
  return dot / Math.sqrt(left * right);
}

async function extractFrame(ffmpegPath: string, videoFile: string, stamp: number, outFile: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(ffmpegPath, ["-y", "-ss", stamp.toFixed(2), "-i", videoFile, "-frames:v", "1", outFile], { stdio: "ignore" });
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error("FRAME_EXTRACT_FAILED"))));
  });
}

export async function inspectTransformationClip(input: {
  video: Buffer;
  startPlate: Buffer;
  endPlate: Buffer;
  shotId: string;
}): Promise<{ findings: PlateQcFinding[]; frames: Buffer[] }> {
  const findings: PlateQcFinding[] = [];
  const bins = await resolveFfmpegBinaries();
  if (!bins.ffmpegExists) {
    return {
      findings: [{ id: `${input.shotId}-motion-qc`, verdict: "needs_human", note: "De videoframes konden niet lokaal worden gelezen. De controle blijft aan." }],
      frames: [],
    };
  }
  const dir = await mkdtemp(path.join(tmpdir(), "hc-575c-motion-"));
  try {
    const videoFile = path.join(dir, "clip.mp4");
    await writeFile(videoFile, input.video);
    const stamps = [0.12, 2.4, 4.7];
    const frames: Buffer[] = [];
    for (const [index, stamp] of stamps.entries()) {
      const frameFile = path.join(dir, `frame-${index}.png`);
      await extractFrame(bins.ffmpegPath, videoFile, stamp, frameFile);
      frames.push(await readFile(frameFile));
    }
    for (const [index, frame] of frames.entries()) {
      const visual = await inspectPlateProduction({
        bytes: frame,
        shotId: `${input.shotId}-motion-${index + 1}`,
        expectedHumans: 1,
        locationId: "cheff-opening",
        seriesScale: true,
        silentCharacter: true,
        clothingStage: "video",
        characters: ["CHEFF"],
        neutralCheffClothing: true,
        referenceBytes: index === 0 ? input.startPlate : index === frames.length - 1 ? input.endPlate : input.startPlate,
      });
      findings.push(...visual.findings);
    }
    const startScore = cosine(await histogram(frames[0]!), await histogram(input.startPlate));
    const endScore = cosine(await histogram(frames[frames.length - 1]!), await histogram(input.endPlate));
    const changeScore = cosine(await histogram(frames[0]!), await histogram(frames[frames.length - 1]!));
    findings.push({
      id: `${input.shotId}-transform-start`,
      verdict: startScore >= 0.72 ? "pass" : startScore >= 0.55 ? "needs_human" : "fail",
      note: "Het begin van de clip is tegen de startplaat gelegd.",
    });
    findings.push({
      id: `${input.shotId}-transform-end`,
      verdict: endScore >= 0.72 ? "pass" : endScore >= 0.55 ? "needs_human" : "fail",
      note: "Het einde van de clip is tegen de eindplaat gelegd.",
    });
    findings.push({
      id: `${input.shotId}-transform-progress`,
      verdict: changeScore <= 0.92 ? "pass" : changeScore <= 0.97 ? "needs_human" : "fail",
      note: changeScore > 0.97
        ? "Begin en einde van de clip lijken te veel op elkaar. Een geleidelijke transformatie is niet zichtbaar."
        : "Begin en einde van de clip verschillen zichtbaar.",
    });
    return { findings, frames };
  } catch {
    return {
      findings: [{ id: `${input.shotId}-motion-qc`, verdict: "needs_human", note: "De videoframes konden niet volledig worden gecontroleerd. De controle blijft aan." }],
      frames: [],
    };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
