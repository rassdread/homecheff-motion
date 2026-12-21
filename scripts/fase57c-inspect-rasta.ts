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
  process.env.STUDIO_PAID_PHASE_A = "1";
  const bytes = readFileSync(process.argv[2] || "/tmp/hc-fase57c-rasta.jpg");
  const shotId = process.argv[3] || "ep3-rasta";
  const local = await inspectPlateProduction({ bytes, shotId, expectedHumans: 1, locationId: "living-room", seriesScale: true, expectedProductCount: 5, silentCharacter: false });
  const vision = await inspectPlateMultimodal({ bytes, shotId });
  console.log(JSON.stringify({ local: local.findings, detections: local.detections, ocr: local.ocr, vision: vision.findings, raw: JSON.parse(vision.raw) }, null, 2));
}

void main();
