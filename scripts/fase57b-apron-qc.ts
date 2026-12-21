import { readFile } from "node:fs/promises";
import { inspectPlateProduction } from "../src/server/studio/live-production-qc";

async function main() {
  const files = [
    ".tmp-fase57/v5/t12-apron.jpg",
    ".tmp-fase57/v5/t16-apron.jpg",
    ".tmp-fase57/v5/t12.jpg",
    ".tmp-fase57/v5/t21.jpg",
    "/tmp/hc-fase56/ep3/t21.jpg",
  ];
  for (const file of files) {
    const result = await inspectPlateProduction({
      bytes: await readFile(file),
      shotId: file,
      expectedHumans: 0,
      seriesScale: true,
      expectedProductCount: file.includes("t21") ? 5 : null,
      locationId: file.includes("ep3/t21") ? "outdoor-stall" : "living-room",
    });
    console.log(JSON.stringify({
      file,
      fails: result.findings.filter((finding) => finding.verdict === "fail").map((finding) => finding.note),
      ocrChef: result.ocr.filter((word) => /chef/i.test(word)),
      detections: result.detections.slice(0, 8).map((item) => `${item.label}:${item.box.height.toFixed(2)}`),
    }));
  }
}

void main();
