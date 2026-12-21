import assert from "node:assert/strict";
import test from "node:test";
import { approvedVoiceForCharacter, RASTA_CHARACTER_ID, CHEFF_CHARACTER_ID } from "./studio-approved-character-voices";
import {
  isHistoricalOfficialRastaVoice,
  officialRastaVoiceProfile,
  RASTA_CURRENT_VOICE_ID,
  RASTA_HISTORICAL_VOICE_ID,
  resolveVoiceIdForNewProduction,
  speechReuseAllowed,
} from "./studio-character-voice-binding";
import { resolveLiveVoice } from "./studio-live-voice";
import { homecheffSeriesIdentity } from "./studio-series-identity";
import { audioQcBlocksLipsync, preLipsyncAudioQc } from "./studio-live-audio-qc";
import { evaluateVisemeReview } from "./studio-live-lipsync-timing";
import { LAMP_VOICE_RIGHTS } from "./studio-2-voice-rights";
import { readFileSync } from "node:fs";

test("official Rasta uses Denzel for new productions and keeps Donovan historical", () => {
  assert.equal(approvedVoiceForCharacter(RASTA_CHARACTER_ID)?.voiceId, RASTA_CURRENT_VOICE_ID);
  assert.equal(approvedVoiceForCharacter(RASTA_CHARACTER_ID)?.voiceName, "Denzel - Jamaican, Raspy, and Deep");
  assert.equal(approvedVoiceForCharacter(CHEFF_CHARACTER_ID)?.voiceId, "qbcUCuBjo1M1zPB7flaB");
  assert.equal(isHistoricalOfficialRastaVoice(RASTA_HISTORICAL_VOICE_ID), true);
  assert.equal(officialRastaVoiceProfile(), `library:${RASTA_CURRENT_VOICE_ID}`);
  assert.equal(homecheffSeriesIdentity("owner").characters.find((character) => character.name === "Rasta")?.voiceId, RASTA_CURRENT_VOICE_ID);
});

test("a stale Rasta library voice cannot override the official binding", () => {
  const resolved = resolveLiveVoice({
    speaker: "Rasta",
    ownerEmail: "steve@homecheff.eu",
    libraryVoices: [{ name: "Rasta", voiceId: RASTA_HISTORICAL_VOICE_ID }],
  });
  assert.equal(resolved.voiceId, RASTA_CURRENT_VOICE_ID);
  assert.equal(resolved.modelId, "eleven_v4");
  assert.equal(resolved.settings.similarity_boost, 0.78);
  assert.equal(resolveVoiceIdForNewProduction({
    characterId: RASTA_CHARACTER_ID,
    storedVoiceId: `library:${RASTA_HISTORICAL_VOICE_ID}`,
  }), RASTA_CURRENT_VOICE_ID);
  assert.equal(resolveVoiceIdForNewProduction({
    characterId: RASTA_CHARACTER_ID,
    storedVoiceId: RASTA_HISTORICAL_VOICE_ID,
    historicalPlayback: true,
  }), RASTA_HISTORICAL_VOICE_ID);
});

test("other customers keep their own library voice", () => {
  assert.equal(resolveLiveVoice({
    speaker: "Bakker",
    ownerEmail: "bakker@example.com",
    libraryVoices: [{ name: "Bakker", voiceId: "voice-baker" }],
  }).voiceId, "voice-baker");
});

test("old Rasta speech is not reused after the official voice change", () => {
  assert.equal(speechReuseAllowed({
    speaker: "Rasta",
    storedVoiceId: RASTA_HISTORICAL_VOICE_ID,
    currentVoiceId: RASTA_CURRENT_VOICE_ID,
    homeCheffOwner: true,
  }), false);
  assert.equal(speechReuseAllowed({
    speaker: "Rasta",
    storedVoiceId: null,
    currentVoiceId: RASTA_CURRENT_VOICE_ID,
    homeCheffOwner: true,
  }), false);
  assert.equal(speechReuseAllowed({
    speaker: "DESIGNER",
    storedVoiceId: null,
    currentVoiceId: "Bh4tkGuEEIADxUACafG5",
    homeCheffOwner: true,
  }), true);
});

test("historical lamp rights still record Donovan for stored versions", () => {
  const rasta = LAMP_VOICE_RIGHTS.find((row) => row.speaker === "Rasta");
  assert.equal(rasta?.voiceId, RASTA_HISTORICAL_VOICE_ID);
});

test("the private Studio app stays out of robots and search snippets", () => {
  const robots = readFileSync("src/app/robots.ts", "utf8");
  assert.match(robots, /\/studio\/app\//);
});

test("noisy or unidentified source audio cannot start lipsync as a pass", () => {
  const noisy = preLipsyncAudioQc({
    shotId: "ep3-rasta",
    speaker: "Rasta",
    expectedVoiceId: RASTA_CURRENT_VOICE_ID,
    noiseFloorDb: -30,
    pronunciationOk: null,
  });
  assert.equal(audioQcBlocksLipsync(noisy), true);
  const viseme = evaluateVisemeReview({ shotId: "ep3-rasta", speaker: "Rasta", audioOffsetMs: 4 });
  assert.equal(viseme.some((finding) => finding.verdict === "pass"), false);
});
