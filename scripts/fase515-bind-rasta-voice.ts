/**
 * Bind official HomeCheff Rasta to Denzel.
 * Other characters are left unchanged. Historical versions keep Donovan audio.
 */

import { existsSync, readFileSync } from "node:fs";

function loadEnvFile(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile(".env");
loadEnvFile(".env.local");

import { prisma } from "../src/lib/prisma";
import { RASTA_CHARACTER_ID } from "../src/lib/studio-approved-character-voices";
import {
  officialRastaVoiceProfile,
  RASTA_CURRENT_VOICE_ID,
  RASTA_CURRENT_VOICE_NAME,
  RASTA_HISTORICAL_VOICE_ID,
} from "../src/lib/studio-character-voice-binding";

async function main() {
  const character = await prisma.studioCharacter.findUnique({ where: { id: RASTA_CHARACTER_ID } });
  if (!character) throw new Error("RASTA_CHARACTER_MISSING");
  if (character.voiceProfile.includes(RASTA_CURRENT_VOICE_ID)) {
    console.log(JSON.stringify({ ok: true, reused: true, voiceProfile: character.voiceProfile }));
    return;
  }
  if (!character.voiceProfile.includes(RASTA_HISTORICAL_VOICE_ID) && character.voiceProfile.trim()) {
    throw new Error(`UNEXPECTED_RASTA_VOICE:${character.voiceProfile}`);
  }

  const othersBefore = await prisma.studioCharacter.findMany({
    where: { id: { not: RASTA_CHARACTER_ID } },
    select: { id: true, name: true, voiceProfile: true },
  });

  await prisma.$transaction([
    prisma.studioCharacterVoiceHistory.create({
      data: {
        characterId: character.id,
        eventType: "voice_profile_updated",
        snapshotJson: {
          at: new Date().toISOString(),
          reason: "fase-5.15a-official-rasta-voice",
          before: {
            voiceProfile: character.voiceProfile,
            voiceProvider: character.voiceProvider,
            voiceLanguage: character.voiceLanguage,
            voiceDescription: character.voiceDescription,
            voiceNotes: character.voiceNotes,
            voiceLock: character.voiceLock,
          },
          after: {
            voiceProfile: officialRastaVoiceProfile(),
            voiceName: RASTA_CURRENT_VOICE_NAME,
            historicalVoiceId: RASTA_HISTORICAL_VOICE_ID,
          },
        },
      },
    }),
    prisma.studioCharacter.update({
      where: { id: character.id },
      data: {
        voiceEnabled: true,
        voiceProvider: "elevenlabs",
        voiceProfile: officialRastaVoiceProfile(),
        voiceLanguage: "nl",
        voiceGender: "male",
        voiceDescription: `${RASTA_CURRENT_VOICE_NAME}. Jamaican, raspy, deep. Dutch delivery keeps the natural Caribbean character.`,
        voiceNotes: "Owner-approved default from FASE 5.15A. Model eleven_multilingual_v2 until a Dutch trial is heard. Previous official voice Donovan Wilson remains historical for stored versions. Commercial publication is not verified.",
        voiceLock: true,
      },
    }),
  ]);

  const othersAfter = await prisma.studioCharacter.findMany({
    where: { id: { not: RASTA_CHARACTER_ID } },
    select: { id: true, name: true, voiceProfile: true },
  });
  const changedOthers = othersAfter.filter((row) => {
    const before = othersBefore.find((item) => item.id === row.id);
    return before?.voiceProfile !== row.voiceProfile;
  });
  if (changedOthers.length) throw new Error("OTHER_CHARACTER_VOICE_CHANGED");

  const updated = await prisma.studioCharacter.findUnique({
    where: { id: RASTA_CHARACTER_ID },
    select: { id: true, ownerId: true, voiceProfile: true, voiceLock: true },
  });
  console.log(JSON.stringify({ ok: true, reused: false, updated, otherCharactersUnchanged: othersAfter.length }, null, 2));
}

void main().finally(() => prisma.$disconnect());
