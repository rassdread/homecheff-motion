import { readFileSync, writeFileSync } from "node:fs";
import { inspectPlateProduction } from "../src/server/studio/live-production-qc";
import { visualQcBlocksApproval } from "../src/lib/studio-live-visual-qc";

async function main() {
  const plates = [
    "ep3-plant",
    "ep3-oliebollen",
    "ep3-rasta",
    "ep3-count",
    "ep3-rasta-twenty",
    "ep3-cheff",
    "ep3-sergio",
    "ep3-cheff-bag",
    "ep3-bag-closeup",
    "ep3-commercial-closeup",
    "ep3-commercial-stall",
    "ep3-commercial-fry",
    "ep3-commercial-pack",
    "ep3-final-pose",
  ];
  const rows = [];
  for (const id of plates) {
    const url = `https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/${id}-plate.png`;
    const bytes = Buffer.from(await (await fetch(url)).arrayBuffer());
    const outdoor = /commercial|bag-closeup/.test(id);
    const result = await inspectPlateProduction({
      bytes,
      shotId: id,
      expectedHumans: id.includes("final-pose") ? 4 : id.includes("commercial") || id.includes("bag-closeup") ? 0 : 1,
      locationId: id.includes("final-pose") || !outdoor ? "living-room" : id.includes("closeup") ? "product-closeup" : "outdoor-stall",
      seriesScale: !id.includes("commercial") && !id.includes("bag-closeup"),
      expectedProductCount: !outdoor && !id.includes("final-pose") ? 5 : id.includes("final-pose") ? 5 : null,
      silentCharacter: id.includes("cheff"),
    });
    rows.push({
      id,
      fail: visualQcBlocksApproval(result.findings),
      fails: result.findings.filter((finding) => finding.verdict === "fail").map((finding) => finding.id),
      human: result.findings.filter((finding) => finding.verdict === "needs_human").map((finding) => finding.id),
    });
  }
  writeFileSync("/tmp/fase57d-v8/plate-qc.json", JSON.stringify(rows, null, 2));
  console.log(JSON.stringify(rows, null, 2));
}

void main();
