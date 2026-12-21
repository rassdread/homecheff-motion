import { prisma } from "../src/lib/prisma";
import { readLiveProductionState } from "../src/server/studio/live-montage-job";

async function main() {
  const project = await prisma.animationProject.findFirst({
    where: { id: "cmxuxj6n50001dhoi31whf53v" },
    select: { studioHandoffJson: true },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  console.log(JSON.stringify({
    music: state?.music ?? null,
    standaloneMusicUrl: state?.standaloneMusicUrl ?? null,
    sfxCues: state?.sfxCues ?? null,
    audioLayers: state?.audioLayers ?? null,
  }, null, 2));
}

void main().finally(() => prisma.$disconnect());
