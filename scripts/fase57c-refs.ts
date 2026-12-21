import { prisma } from "../src/lib/prisma";

async function main() {
  const rows = await prisma.studioCharacter.findMany({
    where: { OR: [{ ownerId: "cmsnergcy0000ih04f3fl6ljp" }, { id: { in: ["cmxgs7euv001fkw08764lu15b", "cmxgs7c7h000xkw08txg58duk", "cmxgs7h62001xkw08ipk56exl", "cmxgsibbu005vkw08f072si5j"] } }] },
    select: { id: true, ownerId: true, name: true, referenceImageUrl: true },
    take: 40,
  });
  console.log(JSON.stringify(rows.map((row) => ({ id: row.id, ownerId: row.ownerId, name: row.name, hasImage: Boolean(row.referenceImageUrl) })), null, 2));
  await prisma.$disconnect();
}

void main();
