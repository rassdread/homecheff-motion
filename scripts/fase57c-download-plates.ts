import { writeFile } from "node:fs/promises";
import { prisma } from "../src/lib/prisma";
import { readLiveProductionState } from "../src/server/studio/live-montage-job";

async function main() {
  const project = await prisma.animationProject.findFirst({ where: { id: "cmxuxj6n50001dhoi31whf53v" }, select: { studioHandoffJson: true } });
  const state = readLiveProductionState(project?.studioHandoffJson);
  for (const shot of state?.shots ?? []) {
    if (!shot.plateUrl) continue;
    const response = await fetch(shot.plateUrl);
    await writeFile(`/tmp/hc-fase57c-${shot.id}.png`, Buffer.from(await response.arrayBuffer()));
    console.log(shot.id, shot.plateUrl);
  }
  await prisma.$disconnect();
}

void main();
