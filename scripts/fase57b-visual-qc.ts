/**
 * Blind visual QC on existing episode frames.
 * The evaluator receives only the image and generic scene counts.
 * Defect labels are applied after scoring.
 */

import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { inspectPlateProduction, productionQcAvailable } from "../src/server/studio/live-production-qc";
import { localQcProductionCost } from "../src/lib/studio-live-cost-ledger";
import { paidMultimodalQcBudget } from "../src/lib/studio-live-visual-qc";

type Frame = { id: string; file: string; set: "positive" | "negative" };

async function framesIn(dir: string, set: Frame["set"]): Promise<Frame[]> {
  const names = (await readdir(dir)).filter((name) => name.endsWith(".jpg") || name.endsWith(".png"));
  return names.map((name) => ({ id: `${set}-${name}`, file: path.join(dir, name), set }));
}

async function main() {
  const available = await productionQcAvailable();
  const frames = [
    ...await framesIn("/tmp/hc-fase56/ep1", "positive"),
    ...await framesIn("/tmp/hc-fase56/ep2", "positive"),
    ...await framesIn("/tmp/hc-fase56/ep3", "negative"),
  ];
  const rows = [];
  for (const frame of frames) {
    const bytes = await readFile(frame.file);
    const result = await inspectPlateProduction({
      bytes,
      shotId: frame.id,
      expectedHumans: 0,
      seriesScale: true,
    });
    rows.push({
      id: frame.id,
      set: frame.set,
      fails: result.findings.filter((finding) => finding.verdict === "fail").map((finding) => finding.id),
      needsHuman: result.findings.filter((finding) => finding.verdict === "needs_human").map((finding) => finding.id),
      ocr: result.ocr.slice(0, 12),
      detections: result.detections.map((item) => `${item.label}:${item.confidence.toFixed(2)}:${item.box.height.toFixed(2)}`),
      costUsd: result.costUsd,
    });
  }
  const report = {
    available,
    frames: rows.length,
    costPerCheckUsd: localQcProductionCost(1).usd,
    costPerProductionUsd: localQcProductionCost(14).usd,
    paidVision: paidMultimodalQcBudget(14),
    rows,
  };
  await writeFile("/tmp/hc-fase57b-visual-qc.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ available, frames: rows.length, fails: rows.filter((row) => row.fails.length).length, paidVisionStarted: false }, null, 2));
}

void main();
