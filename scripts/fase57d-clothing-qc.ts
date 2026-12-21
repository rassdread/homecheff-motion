import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { inspectPlateProduction } from "../src/server/studio/live-production-qc";
import { clothingQcFromOcr, clothingRepairQuote, episode3ChristmasVisitChoices } from "../src/lib/studio-live-clothing";
import { visualQcBlocksApproval } from "../src/lib/studio-live-visual-qc";

const plates: Array<{ id: string; characters: string[] }> = [
  { id: "ep3-plant", characters: ["DESIGNER", "Rasta"] },
  { id: "ep3-oliebollen", characters: ["DESIGNER"] },
  { id: "ep3-rasta", characters: ["Rasta"] },
  { id: "ep3-count", characters: ["DESIGNER"] },
  { id: "ep3-rasta-twenty", characters: ["Rasta"] },
  { id: "ep3-cheff", characters: ["CHEFF"] },
  { id: "ep3-sergio", characters: ["Sergio", "CHEFF"] },
  { id: "ep3-cheff-bag", characters: ["CHEFF"] },
  { id: "ep3-bag-closeup", characters: ["Sergio"] },
  { id: "ep3-commercial-closeup", characters: [] },
  { id: "ep3-commercial-stall", characters: [] },
  { id: "ep3-commercial-fry", characters: [] },
  { id: "ep3-commercial-pack", characters: [] },
  { id: "ep3-final-pose", characters: ["Sergio", "Rasta", "DESIGNER", "CHEFF"] },
];

async function main() {
  mkdirSync("/tmp/fase57d-v8/clothing", { recursive: true });
  const rows = [];
  for (const plate of plates) {
    const bytes = readFileSync(`/tmp/fase57d-v8/plates/${plate.id}.png`);
    const result = await inspectPlateProduction({
      bytes,
      shotId: plate.id,
      expectedHumans: plate.characters.length,
      locationId: plate.id.includes("commercial") ? (plate.id.includes("closeup") ? "product-closeup" : "outdoor-stall") : "living-room",
      seriesScale: plate.characters.length > 0,
      expectedProductCount: plate.id.includes("commercial") ? null : 5,
      silentCharacter: plate.characters.includes("CHEFF"),
      characters: plate.characters,
      clothingStage: "plate",
    });
    const clothing = result.findings.filter((finding) => finding.id.includes("clothing"));
    rows.push({
      id: plate.id,
      ocrHit: result.ocr.filter((word) => /home|che|design|rasta|logo/i.test(word)),
      clothing,
      fail: visualQcBlocksApproval(result.findings),
    });
  }
  const videoFrames = ["t1", "t8", "t36"];
  const videoRows = [];
  for (const name of videoFrames) {
    try {
      const bytes = readFileSync(`/tmp/fase57d-v8/frames/${name}.jpg`);
      const result = await inspectPlateProduction({
        bytes,
        shotId: `video-${name}`,
        expectedHumans: name === "t36" ? 4 : 2,
        locationId: "living-room",
        seriesScale: true,
        characters: name === "t36" ? ["Sergio", "Rasta", "DESIGNER", "CHEFF"] : name === "t8" ? ["DESIGNER"] : ["DESIGNER", "Rasta"],
        clothingStage: "video",
      });
      videoRows.push({
        name,
        clothing: result.findings.filter((finding) => finding.id.includes("clothing")),
        ocrHit: result.ocr.filter((word) => /home|che|design/i.test(word)),
      });
    } catch {
      videoRows.push({ name, missing: true });
    }
  }
  const report = {
    choices: episode3ChristmasVisitChoices(),
    repair: clothingRepairQuote(plates.map((plate) => plate.id)),
    plates: rows,
    video: videoRows,
    unauthorizedDetected: rows.filter((row) => row.clothing.some((finding) => finding.verdict === "fail")).map((row) => row.id),
    sampleOcrRule: clothingQcFromOcr({ shotId: "sample", ocr: ["HomeCheff", "DESIGNER"], characters: ["DESIGNER"] }),
  };
  writeFileSync("/tmp/fase57d-v8/clothing-qc.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    unauthorizedDetected: report.unauthorizedDetected,
    repair: report.repair,
    video: videoRows.map((row) => ({ name: row.name, clothing: "clothing" in row ? row.clothing : row })),
  }, null, 2));
}

void main();
