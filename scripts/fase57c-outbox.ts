import { prisma } from "../src/lib/prisma";

async function main() {
  const row = await prisma.studioBrandKit.findFirst({
    where: { ownerId: "cmsnergcy0000ih04f3fl6ljp", name: "studio-mail-outbox" },
    select: { kitJson: true },
  });
  const json = row?.kitJson as { items?: Array<Record<string, unknown>> } | null;
  console.log(JSON.stringify((json?.items ?? []).slice(0, 5), null, 2));
  await prisma.$disconnect();
}

void main();
