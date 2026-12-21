import { prisma } from "../src/lib/prisma";

async function main() {
  const rows = await prisma.providerCostEvent.findMany({
    where: { provider: "vidu", projectId: "cmxuxj6n50001dhoi31whf53v" },
  });
  for (const row of rows) {
    const meta = row.metadataJson && typeof row.metadataJson === "object" && !Array.isArray(row.metadataJson)
      ? row.metadataJson as Record<string, unknown>
      : {};
    await prisma.providerCostEvent.update({
      where: { id: row.id },
      data: {
        isEstimated: true,
        metadataJson: { ...meta, certainty: "estimated", costClass: "estimated" },
      },
    });
  }
  console.log(JSON.stringify({ restored: rows.length }));
  await prisma.$disconnect();
}

void main();
