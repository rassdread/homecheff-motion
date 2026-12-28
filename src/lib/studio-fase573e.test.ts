import assert from "node:assert/strict";
import test from "node:test";
import { liveProductionBudgetUsd } from "./studio-certification-573b";
import { budgetAllows } from "./studio-live-cost-guard";
import { paidLiveGenerationAllowed } from "./studio-live-paid-gate";
import {
  CHARACTER_RESOLVER_VERSION,
  STUDIO_RELEASE_CONTRACT,
  assessReleaseCompatibility,
} from "./studio-release-compatibility";
import { q3Turbo1080Quote, viduLipsyncQuote } from "./studio-2-vidu-quote";
import { OPENAI_DALLE3_IMAGE_USD, OPENAI_VISION_BASE_USD } from "./studio-cost-estimates";
import { classifyChatDirectorIntent } from "./studio-chat-director";
import { planFollowUpReuse } from "./studio-follow-up-reuse";
import { classifyMusicAdjustment, isMusicVolumeInstruction } from "./studio-music-intent";
import { canonicalCharacterName, characterVariantKind } from "./studio-character-production-lock";
import { clothingProfileFor, identityPromptForCharacter, selectOutfit } from "./studio-live-clothing";
import { wardrobeFor } from "./studio-digital-wardrobe";
import { resolveProductionCharacter } from "./studio-character-resolver";

test("release compatibility refuses a healthy worker that omits shared contracts", () => {
  const missing = assessReleaseCompatibility({
    frontendCommit: "edc7ccf37afb5e7955e5bbd9744ce864032d595e",
    workerCommit: "58040c9f69bcd743fa3fc6f766db785feed7dec5",
    workerHealthOk: true,
    frontendContract: STUDIO_RELEASE_CONTRACT,
    workerContract: null,
    hasSubtitles: true,
    hasAss: true,
    fontReadable: true,
  });
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.equal(missing.code, "WORKER_CONTRACT_MISSING");
});

test("matching contracts stay compatible when Git SHAs differ", () => {
  const compatible = assessReleaseCompatibility({
    frontendCommit: "frontend-only-docs",
    workerCommit: "worker-montage-fix",
    workerHealthOk: true,
    frontendContract: STUDIO_RELEASE_CONTRACT,
    workerContract: STUDIO_RELEASE_CONTRACT,
    hasSubtitles: true,
    hasAss: true,
    fontReadable: true,
  });
  assert.equal(compatible.ok, true);
  if (compatible.ok) {
    assert.equal(compatible.shaMatch, false);
    assert.equal(compatible.contractMatch, true);
  }
});

test("a contract mismatch blocks production even when both healthchecks pass", () => {
  const mismatch = assessReleaseCompatibility({
    frontendCommit: "aaa",
    workerCommit: "bbb",
    workerHealthOk: true,
    frontendContract: STUDIO_RELEASE_CONTRACT,
    workerContract: { ...STUDIO_RELEASE_CONTRACT, characterResolver: "legacy-name-lookup" },
    hasSubtitles: true,
    hasAss: true,
    fontReadable: true,
  });
  assert.equal(mismatch.ok, false);
  if (!mismatch.ok) assert.equal(mismatch.code, "WORKER_CONTRACT_MISMATCH");
  assert.equal(CHARACTER_RESOLVER_VERSION, STUDIO_RELEASE_CONTRACT.characterResolver);
});

test("a 1080p catalog mismatch blocks production even when contracts match", () => {
  const mismatch = assessReleaseCompatibility({
    frontendCommit: "aaa",
    workerCommit: "aaa",
    workerHealthOk: true,
    frontendContract: STUDIO_RELEASE_CONTRACT,
    workerContract: STUDIO_RELEASE_CONTRACT,
    hasSubtitles: true,
    hasAss: true,
    fontReadable: true,
    frontendCatalog1080pHc: 82,
    workerCatalog1080pHc: null,
  });
  assert.equal(mismatch.ok, false);
  if (!mismatch.ok) assert.equal(mismatch.code, "WORKER_PRICE_CATALOG_MISMATCH");
});

test("the authorized live production cap is 2.50 and unknown cost still blocks", () => {
  assert.equal(liveProductionBudgetUsd("steve@homecheff.eu"), 2.5);
  assert.equal(budgetAllows({ spentUsd: 2.47, reservedUsd: 0, nextUsd: 0.04, budgetUsd: 2.5 }).allowed, false);
  assert.equal(budgetAllows({ spentUsd: null, reservedUsd: 0, nextUsd: 0.04, budgetUsd: 2.5 }).allowed, false);
  assert.equal(paidLiveGenerationAllowed("plate"), false);
  assert.equal(paidLiveGenerationAllowed("motion"), false);
});

test("the requested music follow-up is recognized without new generation", () => {
  const message = "Maak de achtergrondmuziek iets zachter.";
  assert.equal(classifyChatDirectorIntent(message), "music_volume");
  assert.equal(classifyMusicAdjustment(message), "volume");
  assert.equal(isMusicVolumeInstruction(message), true);
  const quieter = planFollowUpReuse(message);
  assert.equal(quieter.regeneratePictures, false);
  assert.equal(quieter.regenerateVoice, false);
  assert.equal(quieter.regenerateMotion, false);
  assert.equal(quieter.paidGenerationRequired, false);
});

test("series character names keep the official CHEFF wardrobe and identity lock", () => {
  const seriesName = "HomeCheff - The Journey - CHEFF";
  assert.equal(canonicalCharacterName(seriesName), "CHEFF");
  assert.equal(canonicalCharacterName("HomeCheff"), "HomeCheff");
  assert.equal(characterVariantKind(seriesName), "original");
  assert.equal(clothingProfileFor(seriesName)?.characterName, "CHEFF");
  assert.equal(wardrobeFor(seriesName)?.identity.characterName, "CHEFF");
  assert.equal(identityPromptForCharacter(canonicalCharacterName(seriesName)).includes("CHEFF"), true);
  assert.equal(selectOutfit(seriesName, { customerInstruction: "tuin commercial" })?.outfitId, "cheff-work");
  const resolved = resolveProductionCharacter({
    library: [{
      id: "cmxgs7c7h000xkw08txg58duk",
      name: seriesName,
      defaultClothing: "White chef toque, white shirt, green tie, green HomeCheff apron, navy trousers, black shoes.",
      defaultAccessories: "White gloves.",
      appearanceMemory: "zelfde gezicht",
      voiceLock: true,
      voiceProfile: "victor-recorded-line",
      referenceImageUrl: "/brand/cheff.png",
    }],
    query: { name: "CHEFF" },
    customerInstruction: "tuin commercial",
  });
  assert.equal(resolved?.canonicalName, "CHEFF");
  assert.equal(resolved?.lock.clothing?.outfitId, "cheff-work");
  assert.equal(resolved?.lock.identityPrompt.includes("permanent identity only"), true);
});

test("the reconciled 15s trial estimate stays inside the 2.50 cap", () => {
  const plates = 3 * OPENAI_DALLE3_IMAGE_USD;
  const motion = 3 * q3Turbo1080Quote(5).usd;
  const lipsync = 2 * viduLipsyncQuote(5).usd;
  const vision = 3 * OPENAI_VISION_BASE_USD;
  const speech = 0.01;
  const estimated = plates + motion + lipsync + vision + speech;
  assert.equal(Number(estimated.toFixed(3)), 1.341);
  assert.equal(estimated < 2.5, true);
});
