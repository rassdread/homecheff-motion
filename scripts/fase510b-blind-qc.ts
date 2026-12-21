/**
 * Blind visual QC measurement.
 * Files are copied to random names. The detector is not given expected labels.
 * Local pixel/OCR/RT-DETR checks are free. Paid vision stays inside the 5.10B QC cap.
 */

import { createHash, randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { detectObjectsForEditor } from "../src/server/animation-export/local-vision/object-detector";
import { countHangingSugarBalls } from "../src/server/studio/live-hanging-count";
import {
  FASE510B_CONSERVATIVE_VISION_USD,
  fase510bAllows,
  readFase510bLedger,
  reserveFase510b,
  settleFase510b,
  writeFase510bLedger,
} from "../src/lib/studio-fase510b-budget";
import { OPENAI_VISION_BASE_USD } from "../src/lib/studio-cost-estimates";

function loadEnvFile(file: string) {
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

type Sample = {
  source: string;
  approved: boolean;
  defects: string[];
};

const ROOT = process.cwd();
const V9 = path.join(ROOT, ".local-media", "v9", "cmxuxj6n50001dhoi31whf53v");
const V11 = path.join(ROOT, ".local-media", "fase510b", "cmxuxj6n50001dhoi31whf53v");
const OUT = path.join(ROOT, ".local-media", "fase510b", "blind-qc");

const SAMPLES: Sample[] = [
  { source: path.join(V11, "ep3-count.png"), approved: true, defects: [] },
  { source: path.join(V11, "ep3-flashback-stall.png"), approved: true, defects: [] },
  { source: path.join(V11, "ep3-flashback-demy.png"), approved: true, defects: [] },
  { source: path.join(V11, "ep3-flashback-leave.png"), approved: true, defects: [] },
  { source: path.join(V9, "ep3-plant.png"), approved: true, defects: [] },
  { source: path.join(V9, "ep3-final-pose.png"), approved: true, defects: [] },
  { source: path.join(V9, "ep3-count.png"), approved: false, defects: ["white_gloves"] },
  { source: path.join(V9, "ep3-flashback-handover.png"), approved: false, defects: ["wall_intersection"] },
  { source: path.join(V9, "ep3-flashback-demy.rejected-2026-12-20T21-44-48-215Z.png"), approved: false, defects: ["cartoon_human"] },
  { source: path.join(V9, "ep3-flashback-stall.rejected-2026-12-20T21-44-02-369Z.png"), approved: false, defects: ["unwanted_people"] },
  { source: path.join(V9, "ep3-v9-group-outfit.png"), approved: false, defects: ["group_pose"] },
  { source: path.join(V11, "ep3-flashback-stall.rejected-2026-12-21T00-44-45-808Z.png"), approved: false, defects: ["unwanted_people"] },
  { source: path.join(V11, "ep3-flashback-demy.rejected-2026-12-21T00-45-25-166Z.png"), approved: false, defects: ["group_pose"] },
  { source: path.join(V9, "ep3-flashback-leave.rejected-2026-12-20T21-46-12-622Z.png"), approved: false, defects: ["unwanted_people"] },
];

async function ocr(file: string): Promise<string> {
  const { spawnSync } = await import("node:child_process");
  const result = spawnSync("tesseract", [file, "stdout", "-l", "eng+nld", "--psm", "11"], { encoding: "utf8" });
  return result.status === 0 ? result.stdout : "";
}

function whiteGloveScore(bytes: Buffer, width: number, height: number): Promise<number> {
  return sharp(bytes)
    .extract({
      left: Math.round(width * 0.55),
      top: Math.round(height * 0.38),
      width: Math.round(width * 0.35),
      height: Math.round(height * 0.28),
    })
    .raw()
    .toBuffer({ resolveWithObject: true })
    .then(({ data, info }) => {
      let white = 0;
      const pixels = info.width * info.height;
      for (let i = 0; i < data.length; i += info.channels) {
        const r = data[i] ?? 0;
        const g = data[i + 1] ?? 0;
        const b = data[i + 2] ?? 0;
        if (r > 210 && g > 210 && b > 210) white += 1;
      }
      return pixels ? white / pixels : 0;
    });
}

async function localInspect(file: string) {
  const started = Date.now();
  const bytes = readFileSync(file);
  const meta = await sharp(bytes).metadata();
  const detected = await detectObjectsForEditor(file);
  const people = (detected.detections ?? []).filter((item) => item.label === "person" && item.confidence >= 0.35);
  const hanging = await countHangingSugarBalls(bytes);
  const text = await ocr(file);
  const gloves = await whiteGloveScore(bytes, meta.width ?? 1080, meta.height ?? 1920);
  const tallest = people.reduce((max, item) => Math.max(max, item.box.height), 0);
  const findings: string[] = [];
  if (people.length >= 4) findings.push("group_pose");
  if (people.length >= 3) findings.push("unwanted_people");
  if (gloves > 0.08) findings.push("white_gloves");
  if (hanging.confident && hanging.count !== 5 && hanging.count > 0) findings.push("wrong_product_count");
  if (/sweet\s*&\s*salt|demy|zevenmanshaven/i.test(text) && /commercial|kaart/i.test(text)) findings.push("wrong_business_name");
  if (/versgebakken/i.test(text)) findings.push("invented_signage");
  if (people.length && tallest < 0.28) findings.push("wrong_scale");
  return {
    people: people.length,
    hanging: hanging.count,
    hangingConfident: hanging.confident,
    ocr: text.replace(/\s+/g, " ").trim().slice(0, 240),
    gloveScore: Math.round(gloves * 1000) / 1000,
    tallest,
    findings,
    ms: Date.now() - started,
    detectorFailed: Boolean(detected.failed),
  };
}

async function visionInspect(file: string): Promise<{ raw: string; usd: number; findings: string[]; uncertain: boolean }> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("OPENAI_API_KEY");
  const jpeg = await sharp(readFileSync(file)).resize({ width: 768, withoutEnlargement: true }).jpeg({ quality: 70 }).toBuffer();
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [{
        role: "user",
        content: [
          { type: "text", text: "Inspect this film still. Return JSON only: peopleCount, extraUnknownPeople, whiteGloves, clothingLogo, wrongShoes, cartoonHumanFace, bodyThroughWallOrCounter, handsThroughGlass, stallOnRoadway, hangingBallCount, readableText, uncertain, notes. Do not guess hidden objects. If unsure set uncertain true." },
          { type: "image_url", image_url: { url: `data:image/jpeg;base64,${jpeg.toString("base64")}` } },
        ],
      }],
    }),
  });
  const json = await response.json() as { choices?: Array<{ message?: { content?: string } }>; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  const raw = json.choices?.[0]?.message?.content ?? "";
  const parsed = raw ? JSON.parse(raw) as Record<string, unknown> : {};
  const findings: string[] = [];
  if (parsed.extraUnknownPeople === true || (typeof parsed.peopleCount === "number" && parsed.peopleCount >= 3)) findings.push("unwanted_people");
  if (parsed.whiteGloves === true) findings.push("white_gloves");
  if (parsed.clothingLogo === true) findings.push("clothing_logo");
  if (parsed.wrongShoes === true) findings.push("wrong_shoes");
  if (parsed.cartoonHumanFace === true) findings.push("cartoon_human");
  if (parsed.bodyThroughWallOrCounter === true) findings.push("wall_intersection");
  if (parsed.handsThroughGlass === true) findings.push("hands_through_glass");
  if (parsed.stallOnRoadway === true) findings.push("stall_on_road");
  if (typeof parsed.hangingBallCount === "number" && parsed.hangingBallCount !== 5) findings.push("wrong_product_count");
  const tokens = (json.usage?.prompt_tokens ?? 0) + (json.usage?.completion_tokens ?? 0);
  const usd = tokens > 0 ? Math.max(OPENAI_VISION_BASE_USD, tokens * 0.0000006) : OPENAI_VISION_BASE_USD;
  return { raw, usd, findings, uncertain: parsed.uncertain === true };
}

async function main() {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  mkdirSync(OUT, { recursive: true });
  const blinded = SAMPLES.filter((sample) => existsSync(sample.source)).map((sample) => {
    const id = randomBytes(6).toString("hex");
    const dest = path.join(OUT, `${id}.png`);
    copyFileSync(sample.source, dest);
    return { id, dest, approved: sample.approved, defects: sample.defects, sourceHash: createHash("sha256").update(sample.source).digest("hex").slice(0, 12) };
  });
  writeFileSync(path.join(OUT, "hidden-key.json"), JSON.stringify(blinded.map((item) => ({ id: item.id, approved: item.approved, defects: item.defects, sourceHash: item.sourceHash })), null, 2));
  const localRows = [];
  for (const item of blinded) {
    const observed = await localInspect(item.dest);
    localRows.push({ id: item.id, ...observed });
  }
  const visionRows = [];
  for (const item of blinded.slice(0, 4)) {
    const gate = fase510bAllows(readFase510bLedger(), FASE510B_CONSERVATIVE_VISION_USD, "qc");
    if (!gate.allowed) break;
    const reserved = reserveFase510b(readFase510bLedger(), { purpose: "blind-qc-vision", category: "qc", shotId: item.id, estimatedUsd: FASE510B_CONSERVATIVE_VISION_USD });
    writeFase510bLedger(reserved.rows);
    try {
      const vision = await visionInspect(item.dest);
      writeFase510bLedger(settleFase510b(readFase510bLedger(), vision.usd, "ok"));
      visionRows.push({ id: item.id, ...vision });
    } catch (error) {
      writeFase510bLedger(settleFase510b(readFase510bLedger(), FASE510B_CONSERVATIVE_VISION_USD, "failed"));
      visionRows.push({ id: item.id, error: String(error), findings: [], uncertain: true, usd: FASE510B_CONSERVATIVE_VISION_USD, raw: "" });
    }
  }
  const key = JSON.parse(readFileSync(path.join(OUT, "hidden-key.json"), "utf8")) as Array<{ id: string; approved: boolean; defects: string[] }>;
  let detected = 0;
  let missed = 0;
  let falsePositive = 0;
  let uncertain = 0;
  const details = key.map((row) => {
    const local = localRows.find((item) => item.id === row.id);
    const vision = visionRows.find((item) => item.id === row.id);
    const findings = [...new Set([...(local?.findings ?? []), ...(vision?.findings ?? [])])];
    const isUncertain = Boolean(vision?.uncertain) || Boolean(local?.detectorFailed);
    if (isUncertain) uncertain += 1;
    if (row.approved) {
      if (findings.length) falsePositive += 1;
    } else if (row.defects.some((defect) => findings.includes(defect))) {
      detected += 1;
    } else {
      missed += 1;
    }
    return { id: row.id, approved: row.approved, expectedDefects: row.defects, findings, uncertain: isUncertain, local, vision: vision ? { findings: vision.findings, uncertain: vision.uncertain, usd: vision.usd } : null };
  });
  const rejected = key.filter((row) => !row.approved).length;
  const approved = key.filter((row) => row.approved).length;
  const report = {
    samples: key.length,
    approved,
    rejected,
    detected,
    missed,
    falsePositive,
    uncertain,
    detectionRate: rejected ? Math.round((detected / rejected) * 1000) / 1000 : 0,
    falsePositiveRate: approved ? Math.round((falsePositive / approved) * 1000) / 1000 : 0,
    uncertainRate: key.length ? Math.round((uncertain / key.length) * 1000) / 1000 : 0,
    localCostUsd: 0,
    visionCostUsd: visionRows.reduce((sum, row) => sum + (row.usd ?? 0), 0),
    metadataOnly: false,
    pixelInspection: true,
    details,
  };
  writeFileSync(path.join(OUT, "blind-qc-report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ...report, details: details.map((row) => ({ id: row.id, approved: row.approved, expectedDefects: row.expectedDefects, findings: row.findings, uncertain: row.uncertain })) }, null, 2));
}

void main();
