import { inspectPlateProduction } from "../src/server/studio/live-production-qc";
import { visualQcBlocksApproval } from "../src/lib/studio-live-visual-qc";

async function main() {
  const url = "https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/ep3-bag-closeup-plate.png";
  const bytes = Buffer.from(await (await fetch(url)).arrayBuffer());
  const result = await inspectPlateProduction({
    bytes,
    shotId: "ep3-bag-closeup",
    expectedHumans: 1,
    locationId: "living-room",
    seriesScale: true,
    expectedProductCount: 5,
  });
  console.log(JSON.stringify({
    fail: visualQcBlocksApproval(result.findings),
    fails: result.findings.filter((finding) => finding.verdict === "fail").map((finding) => finding.id),
  }));
}

void main();
