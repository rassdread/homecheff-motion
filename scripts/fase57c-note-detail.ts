import { prisma } from "../src/lib/prisma";

async function main() {
  const row = await prisma.studioBrandKit.findFirst({
    where: { ownerId: "cmsnergcy0000ih04f3fl6ljp", name: "studio-notification-inbox" },
    select: { kitJson: true },
  });
  const json = row?.kitJson as { items?: Array<Record<string, unknown>>; outbox?: Array<Record<string, unknown>> } | null;
  const items = json?.items ?? [];
  const last = items[items.length - 1] ?? null;
  console.log(JSON.stringify({ last, outbox: json?.outbox?.slice(-3) ?? null, keys: json ? Object.keys(json) : [] }, null, 2));
  await prisma.$disconnect();
}

void main();
