/**
 * Lock Denzel variant E on the official Rasta character.
 * Other characters stay unchanged. Historical versions keep their audio.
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
import { officialRastaVoiceProfile, RASTA_CURRENT_VOICE_ID } from "../src/lib/studio-character-voice-binding";
import { RASTA_SPEECH_STYLE_DRAFT } from "../src/lib/studio-character-speech-style";

async function main() {
  const character = await prisma.studioCharacter.findUnique({ where: { id: RASTA_CHARACTER_ID } });
  if (!character) throw new Error("RASTA_CHARACTER_MISSING");
  if (!character.voiceProfile.includes(RASTA_CURRENT_VOICE_ID)) {
    throw new Error(`UNEXPECTED_RASTA_VOICE:${character.voiceProfile}`);
  }

  const existing = character.voiceProfilesJson && typeof character.voiceProfilesJson === "object" && !Array.isArray(character.voiceProfilesJson)
    ? character.voiceProfilesJson as Record<string, unknown>
    : {};
  const languageProfile = {
    voiceProfile: officialRastaVoiceProfile(),
    voiceProvider: "elevenlabs",
    voiceLanguage: "nl",
    speechStyle: RASTA_SPEECH_STYLE_DRAFT,
  };
  const nextProfiles = {
    ...existing,
    nl: languageProfile,
    en: { ...languageProfile, voiceLanguage: "en" },
  };
  const notes = "Variant E locked: Denzel eleven_v4, similarity 0.78, stability 0.28-0.30, +1 semitone formant-preserving, intra-sentence tempo and melody.";

  const alreadyLocked = character.voiceLock
    && character.voiceNotes.includes("Variant E locked")
    && JSON.stringify(existing.nl ?? null).includes("\"locked\":true");
  if (alreadyLocked) {
    console.log(JSON.stringify({ ok: true, reused: true, voiceProfile: character.voiceProfile, voiceLock: character.voiceLock }));
    return;
  }

  const othersBefore = await prisma.studioCharacter.findMany({
    where: { id: { not: RASTA_CHARACTER_ID } },
    select: { id: true, name: true, voiceProfile: true, voiceProfilesJson: true },
  });

  await prisma.$transaction([
    prisma.studioCharacterVoiceHistory.create({
      data: {
        characterId: character.id,
        eventType: "voice_profile_updated",
        snapshotJson: {
          at: new Date().toISOString(),
          reason: "fase-5.15c-lock-denzel-variant-e",
          before: {
            voiceProfile: character.voiceProfile,
            voiceNotes: character.voiceNotes,
            voiceLock: character.voiceLock,
            voiceProfilesJson: character.voiceProfilesJson,
          },
          after: {
            voiceProfile: officialRastaVoiceProfile(),
            voiceNotes: notes,
            voiceLock: true,
            speechStyle: RASTA_SPEECH_STYLE_DRAFT,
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
        voiceLock: true,
        voiceNotes: notes,
        voiceProfilesJson: nextProfiles,
      },
    }),
  ]);

  const othersAfter = await prisma.studioCharacter.findMany({
    where: { id: { not: RASTA_CHARACTER_ID } },
    select: { id: true, name: true, voiceProfile: true, voiceProfilesJson: true },
  });
  const changedOthers = othersAfter.filter((row, index) => {
    const before = othersBefore[index];
    return !before || before.voiceProfile !== row.voiceProfile || JSON.stringify(before.voiceProfilesJson) !== JSON.stringify(row.voiceProfilesJson);
  });
  if (changedOthers.length) throw new Error("OTHER_CHARACTERS_CHANGED");

  console.log(JSON.stringify({
    ok: true,
    reused: false,
    voiceProfile: officialRastaVoiceProfile(),
    voiceLock: true,
    otherCharactersUnchanged: othersAfter.length,
  }));
}

void main();
