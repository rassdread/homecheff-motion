/**
 * Links comedy source layers and voice profiles onto the local Steve account.
 * It does not copy the films, does not call a provider, and refuses any other database.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { COMEDY_SOURCE_LAYERS } from "../src/lib/studio-source-layers";
import { SERGIO_ACTING_PROFILE } from "../src/lib/studio-2-acting-profile";

const database = process.env.DATABASE_URL ?? "";
if (!database.includes("127.0.0.1") && !database.includes("localhost")) throw new Error("LOCAL_DATABASE_REQUIRED");
if (!database.includes("homecheff_phase4d1")) throw new Error("LOCAL_DATABASE_REQUIRED");

const mediaRoot = process.env.HC_ACCEPTANCE_MEDIA_DIR || "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private";

async function main() {
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.findUnique({ where: { email: "steve@homecheff.eu" } });
    if (!user || user.role !== "user") throw new Error("STEVE_REQUIRED");
    const wallet = await prisma.studioWallet.findUnique({ where: { userId: user.id } });
    const layers = COMEDY_SOURCE_LAYERS.map((layer) => ({
      kind: layer.kind,
      label: layer.label,
      path: layer.path,
      present: existsSync(path.join(mediaRoot, layer.path)),
      separateFromMix: layer.separateFromMix,
    }));
    const project = await prisma.animationProject.findFirst({
      where: { ownerId: user.id, userPrompt: "creative-preset:alles-uit-eigen-tuin" },
    });
    if (!project) throw new Error("COMEDY_PROJECT_MISSING");
    const handoff = (project.studioHandoffJson ?? {}) as { creativeProduction?: Record<string, unknown> };
    await prisma.animationProject.update({
      where: { id: project.id },
      data: {
        studioHandoffJson: {
          ...handoff,
          creativeProduction: {
            ...(handoff.creativeProduction ?? {}),
            sourceLayers: layers,
            mixedMaster: "4F.19",
            separateStemsRequired: true,
          },
        },
      },
    });
    const clonePath = path.join(mediaRoot, "sergio-nl-voice/sergio-nl-clone.json");
    const clone = existsSync(clonePath) ? JSON.parse(readFileSync(clonePath, "utf8")) as { provider?: string; providerVoiceId?: string; name?: string; voiceProfileRef?: string } : null;
    const sergio = await prisma.studioCharacter.findUnique({ where: { ownerId_slug: { ownerId: user.id, slug: "sergio" } } });
    if (sergio && clone?.providerVoiceId && clone.provider === "elevenlabs") {
      await prisma.studioCharacter.update({
        where: { id: sergio.id },
        data: {
          voiceEnabled: true,
          voiceProvider: "elevenlabs",
          voiceProfile: "sergio-nl-provider-clone",
          voiceLanguage: "nl",
          voiceLock: true,
          defaultClothing: SERGIO_ACTING_PROFILE.outfit,
          personalityMemory: SERGIO_ACTING_PROFILE.personality,
          voiceNotes: "Twee profielen: een lokale opname en een bestaande ElevenLabs-kloon. Geen nieuwe kloon.",
          voiceProfilesJson: {
            local_recording: { kind: "local_recording", provider: "", label: "Sergio Nederlands opname", sample: "sergio-nl-training.mp3" },
            provider_clone: { kind: "provider_clone", provider: "elevenlabs", label: clone.name ?? "Sergio Nederlands", voiceProfileRef: clone.voiceProfileRef ?? clone.providerVoiceId },
          },
        },
      });
    }
    const cheff = await prisma.studioCharacter.findUnique({ where: { ownerId_slug: { ownerId: user.id, slug: "cheff" } } });
    if (cheff) {
      await prisma.studioCharacter.update({
        where: { id: cheff.id },
        data: {
          voiceNotes: "Victor is de catalogusstem. Het oorspronkelijke losse bronbestand staat niet op deze schijf. De opgenomen regel is wel gekoppeld.",
          voiceProfile: "victor-recorded-line",
          appearanceMemory: "Koksmuts hoort bij CHEFF. Niet bij Rasta.",
        },
      });
    }
    const rasta = await prisma.studioCharacter.findUnique({ where: { ownerId_slug: { ownerId: user.id, slug: "rasta" } } });
    if (rasta) {
      await prisma.studioCharacter.update({
        where: { id: rasta.id },
        data: {
          voiceNotes: "Donovan Wilson is de catalogusstem. Het oorspronkelijke losse bronbestand staat niet op deze schijf. De opgenomen regel is wel gekoppeld.",
          voiceProfile: "donovan-recorded-line",
          appearanceMemory: "Geen koksmuts in het haar. De kleding volgt de outfitreferentie.",
        },
      });
    }
    const present = layers.filter((layer) => layer.present).length;
    console.log(JSON.stringify({
      steve: user.email,
      role: user.role,
      balance: wallet?.balance ?? null,
      layers: layers.length,
      present,
      missing: layers.filter((layer) => !layer.present).map((layer) => layer.label),
      sergioCloneLinked: Boolean(clone?.providerVoiceId),
      sergioLocalRecording: layers.some((layer) => layer.kind === "voice-recording" && layer.present),
      victorSourceFile: false,
      donovanSourceFile: false,
      lucySourceFile: false,
    }));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
