import { readFile, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { inspectPlateProduction } from "../src/server/studio/live-production-qc";
import { loadSeriesLibrary } from "../src/server/studio/live-series-store";
import { getViduCreditBalance } from "../src/server/video-providers/vidu-credits";
import { prisma } from "../src/lib/prisma";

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
  const names = ["t1.3.jpg", "t1.jpg", "t12.5.jpg", "t12.jpg", "t16.jpg", "t18.2.jpg", "t21.jpg", "t23.5.jpg", "t28.jpg", "t3.3.jpg", "t8.2.jpg", "t8.jpg"];
  const rows = [];
  for (const name of names) {
    const bytes = await readFile(`/tmp/hc-fase56/ep3/${name}`);
    const living = !["t21.jpg", "t23.5.jpg", "t28.jpg"].includes(name);
    const result = await inspectPlateProduction({
      bytes,
      shotId: name,
      expectedHumans: living ? 1 : 0,
      seriesScale: true,
      locationId: living ? "living-room" : name === "t21.jpg" || name === "t23.5.jpg" ? "living-room" : "series-ending",
      expectedProductCount: 5,
    });
    const fails = result.findings.filter((finding) => finding.verdict === "fail").map((finding) => finding.id);
    const human = result.findings.filter((finding) => finding.verdict === "needs_human").map((finding) => finding.id);
    rows.push({ name, fails, human, ocr: result.ocr.slice(0, 10) });
    console.log(name, "FAIL", fails.join(",") || "-", "HUMAN", human.join(",") || "-");
  }
  const stored = await loadSeriesLibrary("cmsnergcy0000ih04f3fl6ljp", "homecheff-comedy-series");
  const vidu = await getViduCreditBalance({ bypassCache: true });
  const report = {
    detectedFail: rows.filter((row) => row.fails.length).length,
    detectedHumanOrFail: rows.filter((row) => row.fails.length || row.human.length).length,
    total: rows.length,
    rows,
    vidu,
    series: stored
      ? {
          seriesId: stored.seriesId,
          characters: stored.identity.characters.map((character) => ({ name: character.name, id: character.id, refs: character.referenceIds?.length ?? 0 })),
          locations: stored.identity.locations,
          corrections: stored.identity.corrections,
          finalPose: stored.finalPose,
        }
      : null,
  };
  await writeFile("/tmp/fase57c-v7/final-checks.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ detectedFail: report.detectedFail, detectedHumanOrFail: report.detectedHumanOrFail, vidu: report.vidu, series: report.series }, null, 2));
  await prisma.$disconnect();
}

void main();
