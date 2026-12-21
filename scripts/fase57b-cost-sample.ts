import { prisma } from "../src/lib/prisma";

async function main() {
  const row = await prisma.providerCostEvent.findFirst({
    where: { projectId: "cmxuxj6n50001dhoi31whf53v", provider: "vidu" },
    select: { status: true, isEstimated: true, unitsUsed: true, metadataJson: true, completedAt: true },
  });
  console.log(JSON.stringify(row, null, 2));
  await prisma.$disconnect();
}

void main();
