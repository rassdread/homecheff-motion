import { prisma } from "../src/lib/prisma";

async function main() {
  const row = await prisma.studioBrandKit.findFirst({
    where: { ownerId: "cmsnergcy0000ih04f3fl6ljp", name: "studio-notification-inbox" },
    select: { kitJson: true },
  });
  const json = row?.kitJson as { items?: Array<Record<string, unknown>> } | null;
  const items = Array.isArray(json?.items) ? json.items : Array.isArray(json) ? json : [];
  const recent = (items as Array<Record<string, unknown>>).slice(-8).map((item) => ({
    title: item.title,
    kind: item.kind,
    projectId: item.projectId,
    href: item.href ?? item.reviewUrl ?? item.url,
    emailSimulated: item.emailSimulated ?? item.simulatedEmail ?? item.emailStatus,
    createdAt: item.createdAt,
  }));
  console.log(JSON.stringify({ count: items.length, recent }, null, 2));
  await prisma.$disconnect();
}

void main();
