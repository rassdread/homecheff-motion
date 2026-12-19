/**
 * One local customer export for Steve. No provider calls.
 * DATABASE_URL must be 127.0.0.1/homecheff_phase4d1.
 * STEVE_REVISION=stems | comedy
 */
const database = process.env.DATABASE_URL ?? "";
if (!database.includes("127.0.0.1") || !database.includes("homecheff_phase4d1")) {
  throw new Error("LOCAL_DATABASE_REQUIRED");
}

const which = process.env.STEVE_REVISION === "comedy" ? "comedy" : process.env.STEVE_REVISION === "layers" ? "layers" : "stems";

async function main() {
  const { PrismaClient } = await import("@prisma/client");
  const { commitCustomerRevision } = await import("../src/server/studio/customer-local-revision");
  const prisma = new PrismaClient();
  try {
    const prompt = which === "comedy" ? "creative-preset:alles-uit-eigen-tuin" : "creative-preset:steve-separate-stems";
    const logo = "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9/film/4f17/parts/logo.png";
    const project = await prisma.animationProject.findFirst({
      where: { userPrompt: prompt, owner: { email: "steve@homecheff.eu" } },
      include: { renderVersions: { orderBy: { renderVersionNumber: "desc" }, take: 1 } },
    });
    if (!project) throw new Error("PROJECT_MISSING");
    const source = project.renderVersions[0];
    const result = await commitCustomerRevision({
      userId: project.ownerId,
      projectId: project.id,
      sourceVersionId: source?.id ?? null,
      instruction: which === "comedy"
        ? "Verander de ondertiteling, zet hem hoger en voeg aan het einde mijn website toe."
        : which === "layers"
          ? "Zet een aparte beeldtekst, plaats het logo en zet de muziek zachter. De nieuwe gesproken zin wordt alleen voorbereid."
          : "Verander de ondertiteling, zet de achtergrondmuziek iets zachter en voeg aan het einde mijn website toe.",
      subtitle: "GROWN, mon ami. Niet blowen!",
      spoken: which === "layers" ? "GROWN, mon ami. Niet blown, DESIGNER." : "GROWN, mon ami. Niet blown!",
      onscreen: which === "layers" ? "Eigen tuin" : "",
      logoPath: which === "layers" ? logo : "",
      website: "homecheff.eu",
      musicVolume: which === "comedy" ? 1 : 0.7,
      voiceVolume: 1,
      textSize: which === "comedy" ? 5 : 4,
      textX: 0.5,
      textY: which === "comedy" ? 0.7 : 0.82,
      textColor: "white",
      studioCredit: true,
      timecode: null,
      timecodeEnd: null,
    });
    console.log(JSON.stringify({ which, ...result }));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
