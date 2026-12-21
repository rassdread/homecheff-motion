import { writeFile } from "node:fs/promises";
import { prisma } from "../src/lib/prisma";
import { readLiveProductionState } from "../src/server/studio/live-montage-job";

async function main() {
  const project = await prisma.animationProject.findFirst({
    where: { id: "cmxuxj6n50001dhoi31whf53v" },
    select: { studioHandoffJson: true },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  const shot = state?.shots.find((item) => item.id === "ep3-rasta");
  console.log(JSON.stringify({ error: state?.error, status: state?.status, plateUrl: shot?.plateUrl, repairAttempts: (shot as { repairAttempts?: number } | undefined)?.repairAttempts, qc: state?.qc ?? null }, null, 2));
  if (shot?.plateUrl) {
    const response = await fetch(shot.plateUrl);
    const bytes = Buffer.from(await response.arrayBuffer());
    await writeFile("/tmp/hc-fase57c-rasta.jpg", bytes);
    console.log("saved", bytes.length);
  }
  await prisma.$disconnect();
}

void main();
