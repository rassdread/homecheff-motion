import { prisma } from "../src/lib/prisma";
import { loadOrSeedSeriesLibrary } from "../src/server/studio/live-series-store";

async function main() {
  const owner = await prisma.user.findFirst({
    where: { id: "cmsnergcy0000ih04f3fl6ljp" },
    select: { id: true, email: true },
  });
  if (!owner) {
    console.log(JSON.stringify({ seeded: false, reason: "OWNER_NOT_FOUND" }));
    await prisma.$disconnect();
    return;
  }
  const record = await loadOrSeedSeriesLibrary({ ownerId: owner.id, email: owner.email });
  console.log(JSON.stringify({
    seeded: true,
    seriesId: record.seriesId,
    characters: record.identity.characters.map((character) => character.name),
    approvedEpisodeIds: record.approvedEpisodeIds,
    titleIndependent: record.identity.title,
  }));
  await prisma.$disconnect();
}

void main();
