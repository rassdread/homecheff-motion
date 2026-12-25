/**
 * Production-compatible plate observation.
 * Uses RT-DETR, Tesseract and Sharp. macOS Vision is not required.
 * Paid multimodal analysis is not started.
 */

import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { detectObjectsForEditor } from "@/server/animation-export/local-vision/object-detector";
import { visualQcFromAnalysis, type VisualDetection } from "@/lib/studio-live-visual-qc";
import { countHangingSugarBalls, foliageScore } from "@/server/studio/live-hanging-count";
import type { PlateQcFinding } from "@/lib/studio-live-plate-qc";
import { localQcProductionCost } from "@/lib/studio-live-cost-ledger";
import { OPENAI_VISION_BASE_USD, priceGpt4oMiniUsage } from "@/lib/studio-cost-estimates";
import { assertPaidLiveGenerationAllowed } from "@/lib/studio-live-paid-gate";
import { multimodalFindingsFromObservation } from "@/lib/studio-multimodal-qc-findings";

function run(command: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { shell: false, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += String(chunk); });
    child.stderr.on("data", (chunk) => { stderr += String(chunk); });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr || `${command}_${code}`));
    });
  });
}

async function ocrFile(filePath: string): Promise<string[]> {
  const ocrPath = `${filePath}.ocr.png`;
  try {
    await sharp(filePath).resize({ width: 1400, withoutEnlargement: false }).grayscale().normalize().png().toFile(ocrPath);
    const raw = await run("tesseract", [ocrPath, "stdout", "-l", "eng+nld", "--psm", "11"]);
    return raw.split(/\s+/).map((word) => word.trim()).filter(Boolean);
  } catch {
    try {
      const raw = await run("tesseract", [filePath, "stdout", "-l", "eng+nld", "--psm", "11"]);
      return raw.split(/\s+/).map((word) => word.trim()).filter(Boolean);
    } catch {
      return [];
    }
  }
}

async function histogram(bytes: Buffer): Promise<number[]> {
  const { data } = await sharp(bytes).resize(24, 24, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const bins = new Array(24).fill(0);
  for (let index = 0; index < data.length; index += 3) {
    bins[Math.min(7, Math.floor((data[index] ?? 0) / 32))] += 1;
    bins[8 + Math.min(7, Math.floor((data[index + 1] ?? 0) / 32))] += 1;
    bins[16 + Math.min(7, Math.floor((data[index + 2] ?? 0) / 32))] += 1;
  }
  const total = bins.reduce((sum, value) => sum + value, 0) || 1;
  return bins.map((value) => value / total);
}

function cosine(left: number[], right: number[]): number {
  let dot = 0;
  let a = 0;
  let b = 0;
  for (let index = 0; index < left.length; index += 1) {
    dot += (left[index] ?? 0) * (right[index] ?? 0);
    a += (left[index] ?? 0) ** 2;
    b += (right[index] ?? 0) ** 2;
  }
  if (!a || !b) return 0;
  return dot / Math.sqrt(a * b);
}

export async function productionQcAvailable(): Promise<{ rtdetr: boolean; tesseract: boolean; macosVisionRequired: false }> {
  const { access } = await import("node:fs/promises");
  let rtdetr = false;
  try {
    await access(path.join(process.cwd(), "models/object-detector/rtdetr.onnx"));
    rtdetr = true;
  } catch {
    rtdetr = false;
  }
  let tesseract = false;
  try {
    await run("tesseract", ["--version"]);
    tesseract = true;
  } catch {
    tesseract = false;
  }
  return { rtdetr, tesseract, macosVisionRequired: false };
}

export async function inspectPlateProduction(input: {
  bytes: Buffer;
  shotId: string;
  expectedHumans: number;
  locationId?: string | null;
  seriesScale?: boolean;
  expectedProductCount?: number | null;
  silentCharacter?: boolean;
  referenceBytes?: Buffer | null;
  characters?: string[];
  clothingStage?: "plate" | "video";
  authorizedApronText?: string | null;
  neutralCheffClothing?: boolean;
}): Promise<{ findings: PlateQcFinding[]; costUsd: number; detections: VisualDetection[]; ocr: string[] }> {
  const dir = await mkdtemp(path.join(tmpdir(), "hc-prod-qc-"));
  try {
  const safeId = input.shotId.replace(/[^a-zA-Z0-9._-]+/g, "_");
  const filePath = path.join(dir, `${safeId}.png`);
  await writeFile(filePath, input.bytes);
  const detected = await detectObjectsForEditor(filePath);
  const detections: VisualDetection[] = (detected.detections ?? []).map((item) => ({
    label: item.label,
    confidence: item.confidence,
    box: item.box,
  }));
  const ocr = await ocrFile(filePath);
  const apronPath = path.join(dir, `${safeId}-apron.png`);
  const meta = await sharp(input.bytes).metadata();
  const width = meta.width ?? 1080;
  const height = meta.height ?? 1920;
  await sharp(input.bytes)
    .extract({
      left: Math.round(width * 0.18),
      top: Math.round(height * 0.42),
      width: Math.round(width * 0.64),
      height: Math.round(height * 0.28),
    })
    .resize({ width: 1200, withoutEnlargement: false })
    .grayscale()
    .normalize()
    .png()
    .toFile(apronPath);
  ocr.push(...await ocrFile(apronPath));
  let identityScore: number | null = null;
  let authorizedApronText = input.authorizedApronText ?? null;
  if (input.referenceBytes) {
    identityScore = cosine(await histogram(input.bytes), await histogram(input.referenceBytes));
    if (!authorizedApronText) {
      const refPath = path.join(dir, `${safeId}-reference-apron.png`);
      const refMeta = await sharp(input.referenceBytes).metadata();
      const refWidth = refMeta.width ?? 1024;
      const refHeight = refMeta.height ?? 1024;
      await sharp(input.referenceBytes)
        .extract({
          left: Math.round(refWidth * 0.18),
          top: Math.round(refHeight * 0.42),
          width: Math.round(refWidth * 0.64),
          height: Math.round(refHeight * 0.28),
        })
        .resize({ width: 1200, withoutEnlargement: false })
        .grayscale()
        .normalize()
        .png()
        .toFile(refPath);
      authorizedApronText = (await ocrFile(refPath)).join(" ");
    }
  }
  const people = detections.filter((item) => item.label === "person");
  const tallest = people.reduce((max, item) => Math.max(max, item.box.height), 0);
  const furniture = detections.some((item) => /couch|chair|dining table/.test(item.label));
  const miniatureScore = people.length && tallest < 0.3 ? 0.8 : people.length && furniture && tallest < 0.42 ? 0.5 : 0.15;
  const hanging = input.locationId === "living-room" || input.expectedProductCount != null ? await countHangingSugarBalls(input.bytes) : { count: 0, confident: false };
  const foliage = await foliageScore(input.bytes);
  const findings = visualQcFromAnalysis({
    shotId: input.shotId,
    expectedHumans: input.expectedHumans,
    locationId: input.locationId,
    seriesScale: input.seriesScale,
    expectedProductCount: input.expectedProductCount ?? (input.locationId === "living-room" ? 5 : null),
    silentCharacter: input.silentCharacter,
    ocr,
    detections,
    identityScore,
    miniatureScore,
    hangingBallCount: hanging.count,
    hangingBallConfident: hanging.confident,
    foliageScore: foliage,
    expectCheffText: false,
    plateOcr: true,
    characters: input.characters ?? (
      /final-pose/.test(input.shotId) ? ["Sergio", "Rasta", "DESIGNER", "CHEFF"]
        : /plant/.test(input.shotId) ? ["DESIGNER", "Rasta"]
          : /oliebollen|count|designer/.test(input.shotId) ? ["DESIGNER"]
            : /rasta/.test(input.shotId) ? ["Rasta"]
              : /cheff/.test(input.shotId) ? ["CHEFF"]
                : /sergio|bag-closeup/.test(input.shotId) ? ["Sergio"]
                  : []
    ),
    clothingStage: input.clothingStage ?? "plate",
    authorizedApronText,
    neutralCheffClothing: input.neutralCheffClothing,
    rejectedAsset: /handover/.test(input.shotId),
  });
  if (detected.failed) {
    findings.unshift({ id: `${input.shotId}-detector`, verdict: "needs_human", note: "De productiedetector kon dit beeld niet lezen." });
  }
  return { findings, costUsd: localQcProductionCost(1).usd, detections, ocr };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function inspectPlateMultimodal(input: {
  bytes: Buffer;
  shotId: string;
  endCard?: boolean;
  garden?: boolean;
  mascot?: boolean;
  neutralCheffClothing?: boolean;
}): Promise<{ findings: PlateQcFinding[]; costUsd: number; actualUsd: number | null; raw: string }> {
  assertPaidLiveGenerationAllowed("vision");
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("OPENAI_API_KEY");
  const jpeg = await sharp(input.bytes).resize({ width: 768, withoutEnlargement: true }).jpeg({ quality: 70 }).toBuffer();
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0,
      max_tokens: 500,
      response_format: { type: "json_object" },
      messages: [{
        role: "user",
        content: [
          { type: "text", text: "Inspect this vertical film still. Return JSON only with keys: peopleCount (number), hangingFriedBalls (number or null), indoorPlantVisible (boolean), outdoorStreetVisible (boolean), livingRoomFurnitureVisible (boolean), apronText (string or null), chefHatVisible (boolean), miniatureOrToyScale (boolean), mouthOpenAsIfSpeaking (boolean), readableText (string array), notes (string). Count only clearly visible hanging fried dough balls with powdered sugar. Do not guess hidden objects." },
          { type: "image_url", image_url: { url: `data:image/jpeg;base64,${jpeg.toString("base64")}` } },
        ],
      }],
    }),
  });
  const json = await response.json() as { choices?: Array<{ message?: { content?: string } }>; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  const actualUsd = priceGpt4oMiniUsage(json.usage);
  const raw = json.choices?.[0]?.message?.content ?? "";
  if (!response.ok || !raw) throw new Error(`VISION_${response.status}`);
  const parsed = JSON.parse(raw) as {
    hangingFriedBalls?: number | null;
    indoorPlantVisible?: boolean;
    outdoorStreetVisible?: boolean;
    livingRoomFurnitureVisible?: boolean;
    apronText?: string | null;
    miniatureOrToyScale?: boolean;
    mouthOpenAsIfSpeaking?: boolean;
    peopleCount?: number;
    readableText?: string[];
  };
  const findings = multimodalFindingsFromObservation({
    shotId: input.shotId,
    parsed,
    endCard: input.endCard,
    garden: input.garden,
    mascot: input.mascot,
    neutralCheffClothing: input.neutralCheffClothing,
  });
  return { findings, costUsd: OPENAI_VISION_BASE_USD, actualUsd, raw };
}
