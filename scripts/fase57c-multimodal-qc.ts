import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { readFileSync } from "node:fs";
import { inspectPlateMultimodal, inspectPlateProduction } from "../src/server/studio/live-production-qc";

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

async function main() {
  loadEnvFile(".env");
  const dir = "/tmp/hc-fase56/ep3";
  const names = (await readdir(dir)).filter((name) => name.endsWith(".jpg"));
  const rows = [];
  let cost = 0;
  for (const name of names) {
    const bytes = await readFile(path.join(dir, name));
    const local = await inspectPlateProduction({ bytes, shotId: name, expectedHumans: 0, seriesScale: true });
    const vision = await inspectPlateMultimodal({ bytes, shotId: name });
    cost += vision.costUsd;
    const fails = [...local.findings, ...vision.findings].filter((finding) => finding.verdict === "fail").map((finding) => finding.id);
    rows.push({ name, fails, vision: JSON.parse(vision.raw) });
    console.log(name, fails.join(",") || "no-fail");
  }
  const report = { frames: rows.length, detected: rows.filter((row) => row.fails.length).length, costUsd: Math.round(cost * 10000) / 10000, rows };
  await writeFile("/tmp/hc-fase57c-multimodal-qc.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ frames: report.frames, detected: report.detected, costUsd: report.costUsd }));
}

void main();
