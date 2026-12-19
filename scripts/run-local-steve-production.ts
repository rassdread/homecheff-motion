/**
 * Local Steve proof of the second episode.
 * Simulated provider answers only. No wallet movement and no live provider generation.
 */
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { APPROVED_CHARACTER_VOICES } from "../src/lib/studio-approved-character-voices";

const database = process.env.DATABASE_URL ?? "";
if (!database.includes("127.0.0.1") && !database.includes("localhost")) throw new Error("LOCAL_DATABASE_REQUIRED");
if (!database.includes("homecheff_phase4d1")) throw new Error("LOCAL_DATABASE_REQUIRED");

const SECOND = "Maak een tweede aflevering van Alles uit eigen tuin met dezelfde personages, stemmen, kleding en locatie. Bedenk een nieuwe grappige situatie rondom DESIGNER. Houd mijn uitstraling rustig en zelfverzekerd. Gebruik passende reggaemuziek en eindig met ons drieën in de tuin.";
const FOLLOW = "Behoud alles, maar verander alleen de laatste zin van CHEFF en zet de muziek iets zachter.";
const film = "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9/film/4f19/definitief.mp4";

function elevenKey(): string {
  if (process.env.ELEVENLABS_API_KEY?.trim()) return process.env.ELEVENLABS_API_KEY.trim();
  try {
    const line = readFileSync(".env", "utf8").split("\n").find((row) => row.startsWith("ELEVENLABS_API_KEY="));
    return line?.slice("ELEVENLABS_API_KEY=".length).trim().replace(/^"|"$/g, "") ?? "";
  } catch {
    return "";
  }
}

async function main() {
  const { PrismaClient } = await import("@prisma/client");
  const { buildCustomerProposal } = await import("../src/lib/studio-2-customer-proposal");
  const { planCustomerRun, planPartialAgainst } = await import("../src/lib/studio-2-customer-production");
  const { matchOwnedEpisodeLibrary } = await import("../src/server/studio/customer-library-match");
  const { reviseCustomerSimulation, runCustomerSimulation } = await import("../src/server/studio/customer-production-run");
  const prisma = new PrismaClient();
  const beforeFilm = statSync(film).size;
  try {
    const user = await prisma.user.findUnique({ where: { email: "steve@homecheff.eu" } });
    if (!user || user.role !== "user") throw new Error("STEVE_REQUIRED");
    const beforeWallet = await prisma.studioWallet.findUnique({ where: { userId: user.id }, select: { balance: true } });
    const key = elevenKey();
    const voices = [];
    for (const voice of Object.values(APPROVED_CHARACTER_VOICES)) {
      let httpStatus = 0;
      if (key) {
        const response = await fetch(`https://api.elevenlabs.io/v1/voices/${voice.voiceId}`, { headers: { "xi-api-key": key } });
        httpStatus = response.status;
        await response.arrayBuffer().catch(() => undefined);
      }
      voices.push({ name: voice.voiceName, kind: "catalog", commercial: voice.commercialPublication, httpStatus, resolved: httpStatus === 200, filePresent: false });
    }
    const byName = Object.fromEntries(voices.map((voice) => [voice.name, voice]));
    for (const [slug, label] of [["cheff", "Victor"], ["rasta", "Donovan Wilson"]] as const) {
      const row = await prisma.studioCharacter.findUnique({ where: { ownerId_slug: { ownerId: user.id, slug } } });
      const voice = Object.values(APPROVED_CHARACTER_VOICES).find((item) => item.voiceName === label);
      if (!row || !voice) continue;
      const current = (row.voiceProfilesJson ?? {}) as Record<string, unknown>;
      await prisma.studioCharacter.update({
        where: { id: row.id },
        data: {
          voiceEnabled: true,
          voiceProvider: "elevenlabs",
          voiceLanguage: "nl",
          voiceLock: true,
          voiceNotes: `${label} is een bestaande catalogusstem. Het losse bronbestand ontbreekt. De opgenomen regel blijft apart. Commercieel gebruik is niet bevestigd. Er is geen andere stem gekozen.`,
          voiceProfilesJson: {
            ...current,
            recorded_line: { kind: "recorded_line", filePresent: false, label },
            provider_catalog: { kind: "catalog", provider: "elevenlabs", label, commercial: "unverified", voiceProfileRef: `library:${voice.voiceId}` },
          },
        },
      });
    }
    const lucy = Object.values(APPROVED_CHARACTER_VOICES).find((item) => item.voiceName === "Lucy");
    const comedy = await prisma.animationProject.findFirst({ where: { ownerId: user.id, userPrompt: "creative-preset:alles-uit-eigen-tuin" } });
    if (comedy && lucy) {
      const handoff = (comedy.studioHandoffJson ?? {}) as { creativeProduction?: Record<string, unknown> };
      await prisma.animationProject.update({
        where: { id: comedy.id },
        data: {
          studioHandoffJson: {
            ...handoff,
            creativeProduction: {
              ...(handoff.creativeProduction ?? {}),
              voiceLinks: {
                lucy: { kind: "catalog", name: "Lucy", character: "Designer", commercial: "unverified", filePresent: false, linked: true, voiceProfileRef: `library:${lucy.voiceId}` },
              },
            },
          },
        },
      });
    }
    const references = await matchOwnedEpisodeLibrary(user.id, SECOND);
    const proposal = buildCustomerProposal({ messages: [SECOND], references });
    const plan = planCustomerRun({ proposal, messages: [SECOND] });
    if (!plan.simulationReady) throw new Error(`SIMULATION_NOT_READY:${plan.questions.join("|")}`);
    const created = await runCustomerSimulation({ userId: user.id, messages: [SECOND], quoteHash: plan.quoteHash, confirmed: true });
    const stored = await prisma.animationProject.findFirst({ where: { id: created.projectId, ownerId: user.id } });
    const episode = (stored?.studioHandoffJson as { creativeProduction?: { episode?: Parameters<typeof planPartialAgainst>[0] } } | null)?.creativeProduction?.episode;
    if (!episode) throw new Error("EPISODE_REQUIRED");
    const partial = planPartialAgainst(episode, FOLLOW);
    const revised = await reviseCustomerSimulation({
      userId: user.id,
      projectId: created.projectId,
      instruction: FOLLOW,
      quoteHash: partial.quoteHash,
      confirmed: true,
    });
    const afterWallet = await prisma.studioWallet.findUnique({ where: { userId: user.id }, select: { balance: true } });
    const jobs = await prisma.studioGenerationJob.findMany({
      where: { ownerId: user.id, idempotencyKey: { startsWith: "customer-sim:" } },
      select: { creditsReserved: true, creditsCharged: true, creditCost: true, status: true, providerAdapter: true },
    });
    const afterFilm = statSync(film).size;
    console.log(JSON.stringify({
      voices: voices.map(({ name, kind, commercial, httpStatus, resolved, filePresent }) => ({ name, kind, commercial, httpStatus, resolved, filePresent })),
      victor: byName.Victor?.resolved === true,
      donovan: byName["Donovan Wilson"]?.resolved === true,
      lucy: byName.Lucy?.resolved === true,
      script: proposal.episode?.script,
      shots: plan.shots.map((shot) => ({ id: shot.id, seconds: shot.seconds, speaker: shot.speaker, speech: shot.speech, camera: shot.camera, motion: shot.motion, lipsync: shot.lipsync, providerCost: shot.providerCost, customerPrice: shot.customerPrice })),
      payloads: plan.payloads.length,
      projectId: created.projectId,
      version: created.versionNumber,
      videoUrl: created.videoUrl,
      revisedVersion: revised.versionNumber,
      revisedUrl: revised.videoUrl,
      partialKeep: partial.partial?.keep,
      partialPrepare: partial.partial?.prepare,
      musicVolume: partial.musicVolume,
      jobs: jobs.length,
      reserved: jobs.reduce((sum, job) => sum + job.creditsReserved, 0),
      charged: jobs.reduce((sum, job) => sum + job.creditsCharged, 0),
      creditCost: jobs.reduce((sum, job) => sum + job.creditCost, 0),
      adapters: [...new Set(jobs.map((job) => job.providerAdapter))],
      walletBefore: beforeWallet?.balance ?? null,
      walletAfter: afterWallet?.balance ?? null,
      filmBytesBefore: beforeFilm,
      filmBytesAfter: afterFilm,
      outputBytes: statSync(path.join(process.cwd(), ".local-media", "creative", `sim-${plan.quoteHash}`, "version-1.mp4")).size,
    }));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
