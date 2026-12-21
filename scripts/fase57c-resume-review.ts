import { prisma } from "../src/lib/prisma";
import { readLiveProductionState, saveLiveProductionState } from "../src/server/studio/live-montage-job";

async function main() {
  const project = await prisma.animationProject.findFirst({ where: { id: "cmxuxj6n50001dhoi31whf53v" }, select: { studioHandoffJson: true } });
  const state = readLiveProductionState(project?.studioHandoffJson);
  if (!state) throw new Error("STATE_MISSING");
  state.status = "generating";
  state.error = undefined;
  await saveLiveProductionState("cmxuxj6n50001dhoi31whf53v", state);
  console.log(JSON.stringify({ status: state.status, cursor: state.cursor, plates: state.shots.filter((shot) => shot.plateUrl).map((shot) => shot.id) }));
  await prisma.$disconnect();
}

void main();
