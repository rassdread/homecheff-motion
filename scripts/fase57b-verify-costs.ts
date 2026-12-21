import { prisma } from "../src/lib/prisma";

async function main() {
  const open = await prisma.providerCostEvent.findMany({
    where: { provider: "vidu", status: { in: ["running", "pending"] } },
    select: { id: true, status: true, projectId: true, unitsUsed: true },
  });
  const ep3 = await prisma.providerCostEvent.findMany({
    where: { projectId: "cmxuxj6n50001dhoi31whf53v", provider: "vidu" },
    select: { status: true, unitsUsed: true, isEstimated: true, internalCostUsd: true },
  });
  console.log(JSON.stringify({
    stillOpen: open.length,
    ep3: {
      count: ep3.length,
      statuses: [...new Set(ep3.map((row) => row.status))],
      credits: ep3.reduce((sum, row) => sum + (row.unitsUsed ?? 0), 0),
      usd: ep3.reduce((sum, row) => sum + (row.internalCostUsd ?? 0), 0),
      estimated: ep3.filter((row) => row.isEstimated).length,
    },
  }, null, 2));
  await prisma.$disconnect();
}

void main();
