import { readFileSync } from "node:fs";
import { advanceLiveProduction } from "../src/server/studio/customer-live-production";
import { enqueueLiveProduction } from "../src/server/studio/live-production-queue";
import { episode3ApprovedScript } from "../src/lib/studio-episode-3-kerstballen";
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
  process.env.STUDIO_PAID_PHASE_A = "1";
  delete process.env.STUDIO_PAID_LIVE_MOTION;
  const before = await getViduCreditBalance({ bypassCache: true });
  console.log(JSON.stringify({ balanceBefore: before.ok ? before.credits : null }));
  const messages = episode3ApprovedScript();
  let last = "";
  for (let step = 0; step < 80; step += 1) {
    const result = await advanceLiveProduction({
      userId: "cmsnergcy0000ih04f3fl6ljp",
      email: "admin@homecheff.eu",
      role: "user",
      messages,
      quoteHash: "live",
      confirmed: true,
      projectId: "cmxuxj6n50001dhoi31whf53v",
      title: "O DENNENBOOM",
    });
    const status = result.ok ? result.status : result.code;
    const cursor = result.ok ? result.live?.cursor : null;
    const line = `${step} ${status} cursor=${cursor ?? "-"}`;
    if (line !== last) console.log(line);
    last = line;
    if (!result.ok) break;
    if (status === "awaiting_first_approval" || status === "needs_review" || status === "failed") break;
    if (status === "generating") {
      await enqueueLiveProduction({
        ownerId: "cmsnergcy0000ih04f3fl6ljp",
        projectId: "cmxuxj6n50001dhoi31whf53v",
        email: "admin@homecheff.eu",
        role: "user",
        messages,
        title: "O DENNENBOOM",
        quoteHash: result.live?.quoteHash ?? "live",
        phase: "preproduction",
      });
    }
  }
  const after = await getViduCreditBalance({ bypassCache: true });
  console.log(JSON.stringify({ balanceAfter: after.ok ? after.credits : null }));
  await prisma.$disconnect();
}

void main();
