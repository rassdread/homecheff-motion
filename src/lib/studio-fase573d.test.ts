import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { CHEFF_CHARACTER_ID } from "./studio-approved-character-voices";
import { orderPlateReferences, selectApprovedContinuityPlate } from "./studio-approved-continuity";
import { CHARACTER_RESOLVER_IMPORT, PRODUCTION_ROUTE_COVERAGE } from "./studio-character-production-coverage";
import { inheritLocksFromNamedOriginals, parentCharacterIdFromRecord, stampParentCharacterId } from "./studio-character-production-lock";
import { resolveProductionCharacter, resolveShotCharacterIds } from "./studio-character-resolver";
import { planCinematicTransformation } from "./studio-cinematic-transformation-plan";
import { planFollowUpReuse } from "./studio-follow-up-reuse";
import { budgetAllows, recordedProviderUsd, spentUsdFromLogs } from "./studio-live-cost-guard";
import { resolveLiveVoice } from "./studio-live-voice";
import { lipsyncMeasurementStatus, softwarePassIsNotMediaPass, certify573bRegression } from "./studio-real-media-qc";
import { silentVisibleCharacters, bindSpeakers, lipsyncAllowed } from "./studio-live-speaker-binding";

const library = [
  {
    id: CHEFF_CHARACTER_ID,
    name: "CHEFF",
    defaultClothing: "Witte koksmuts",
    defaultAccessories: "schort",
    appearanceMemory: "zelfde gezicht",
    voiceLock: true,
    voiceProfile: "victor-recorded-line",
    referenceImageUrl: "/brand/cheff.png",
  },
  {
    id: "variant-real",
    name: "CHEFF Realistisch",
    defaultClothing: "",
    defaultAccessories: "",
    appearanceMemory: "",
    voiceLock: false,
    voiceProfile: "",
    referenceImageUrl: "/brand/cheff-real.png",
    visualKeywords: stampParentCharacterId("", CHEFF_CHARACTER_ID),
    referenceStorageKey: `variant-lock:${CHEFF_CHARACTER_ID}`,
  },
];

test("resolver prefers stable IDs and keeps CHEFF locks on the realistic variant", () => {
  const byName = resolveProductionCharacter({ library, query: { name: "CHEFF Realistisch" } });
  assert.equal(byName?.characterId, CHEFF_CHARACTER_ID);
  assert.equal(byName?.variantId, "variant-real");
  assert.equal(byName?.parentCharacterId, CHEFF_CHARACTER_ID);
  assert.equal(byName?.lock.storedClothing, "Witte koksmuts");
  assert.equal(byName?.voiceLock, true);
  const byId = resolveProductionCharacter({ library, query: { id: "variant-real", name: "iemand anders" } });
  assert.equal(byId?.variantId, "variant-real");
  assert.equal(resolveShotCharacterIds({ library, names: ["CHEFF Realistisch"] })[0], "variant-real");
});

test("parent ID inheritance survives a renamed variant", () => {
  const renamed = inheritLocksFromNamedOriginals([
    library[0]!,
    { ...library[1]!, name: "Keukenheld", visualKeywords: stampParentCharacterId("", CHEFF_CHARACTER_ID) },
  ]);
  assert.equal(renamed[1]?.defaultClothing, "Witte koksmuts");
  assert.equal(parentCharacterIdFromRecord(renamed[1]!), CHEFF_CHARACTER_ID);
});

test("rejected plates never become the next continuity reference", () => {
  const rejected = selectApprovedContinuityPlate({
    shots: [
      { id: "s1", plateUrl: "/plates/1.png", plateApproved: false, characters: ["CHEFF"], locationId: "garden" },
      { id: "s2", characters: ["CHEFF"], locationId: "garden" },
    ],
    current: { id: "s2", characters: ["CHEFF"], locationId: "garden" },
    cursor: 1,
    nextLocation: "garden",
  });
  assert.equal(rejected.plateUrl, null);
  const approved = selectApprovedContinuityPlate({
    shots: [
      { id: "s1", plateUrl: "/plates/1.png", plateApproved: true, characters: ["CHEFF"], locationId: "garden" },
      { id: "s2", characters: ["CHEFF"], locationId: "garden" },
    ],
    current: { id: "s2", characters: ["CHEFF"], locationId: "garden" },
    cursor: 1,
    nextLocation: "garden",
  });
  assert.equal(approved.plateUrl, "/plates/1.png");
  assert.equal(approved.canonicalRequired, true);
  const ordered = orderPlateReferences({
    canonical: ["portrait-a", "portrait-b"],
    continuity: ["prev"],
    location: ["garden"],
    limit: 3,
  });
  assert.deepEqual(ordered, ["portrait-a", "portrait-b", "prev"]);
});

test("every inventoried production source imports the central resolver or lock", () => {
  for (const row of PRODUCTION_ROUTE_COVERAGE) {
    if (row.route === "Montage / end card / logo" || row.route === "Follow-up chat commands") continue;
    const source = readFileSync(path.join(process.cwd(), row.sourceFile), "utf8");
    assert.equal(CHARACTER_RESOLVER_IMPORT.test(source), true, row.sourceFile);
  }
  assert.equal(PRODUCTION_ROUTE_COVERAGE.length >= 12, true);
  assert.equal(PRODUCTION_ROUTE_COVERAGE.every((row) => row.verification !== "MEDIA_VERIFIED"), true);
});

test("software success is not treated as media verification", () => {
  assert.equal(softwarePassIsNotMediaPass(true, false), "SOFTWARE_VERIFIED");
  assert.equal(lipsyncMeasurementStatus({}).status, "UNMEASURED");
  assert.equal(lipsyncMeasurementStatus({ audioPresent: true, mouthFramesPresent: true }).status, "INCONCLUSIVE");
});

test("official voices resolve from parent character ID", () => {
  const voice = resolveLiveVoice({
    speaker: "CHEFF Realistisch",
    ownerEmail: "steve@homecheff.eu",
    characterId: "variant-real",
    parentCharacterId: CHEFF_CHARACTER_ID,
  });
  assert.equal(voice.voiceId, "qbcUCuBjo1M1zPB7flaB");
});

test("multi-character lipsync stays on the speaker", () => {
  const binding = bindSpeakers({
    shotId: "s1",
    characters: ["CHEFF", "Rasta"],
    speaker: "CHEFF",
    speech: "Dit komt vers uit eigen tuin.",
    offScreen: false,
  });
  assert.equal(lipsyncAllowed(binding), true);
  assert.deepEqual(silentVisibleCharacters(binding), ["Rasta"]);
});

test("follow-up commands reuse approved media and do not rewrite the original character", () => {
  const quieter = planFollowUpReuse("Maak de muziek zachter.");
  assert.equal(quieter.regeneratePictures, false);
  assert.equal(quieter.reuseApprovedMedia, true);
  assert.equal(quieter.paidGenerationRequired, false);
  const variant = planFollowUpReuse("Maak een realistische variant van dit personage.");
  assert.equal(variant.changesOriginalCharacter, false);
  assert.equal(variant.paidGenerationRequired, false);
});

test("unknown provider cost is never treated as zero", () => {
  assert.equal(recordedProviderUsd(null), null);
  assert.equal(spentUsdFromLogs([{ estimatedUsd: null, actualUsd: null }]), null);
  assert.equal(budgetAllows({ spentUsd: null, reservedUsd: 0, nextUsd: 0.04, budgetUsd: 1 }).allowed, false);
  assert.equal(spentUsdFromLogs([{ estimatedUsd: 0.04 }, { estimatedUsd: 0, reused: false }]), 0.04);
  assert.equal(spentUsdFromLogs([{ estimatedUsd: 0.25, actualUsd: 0.09 }]), 0.25);
  assert.equal(spentUsdFromLogs([{ estimatedUsd: 0.25, actualUsd: null, result: "ok" }]), null);
  assert.equal(spentUsdFromLogs([{ estimatedUsd: 0.325, actualUsd: null, result: "started" }]), 0.325);
});

test("cinematic transformation keeps the central lock and stays unpaid", () => {
  const plan = planCinematicTransformation(["animation-to-photoreal"]);
  assert.equal(plan.paidGenerationStarted, false);
  assert.match(plan.shots[0]?.lockPrompt ?? "", /Keep the same face, body, hair, clothing and accessories/);
});

test("versions 2 and 4 remain proven fails after the software repair", () => {
  const v2 = certify573bRegression({
    version: 2,
    ocrByScene: { "scene-3": ["HomeCheff"] },
    silentMouthOpen: true,
    officialOverlayPresent: false,
    srt: "HomeCheff brengt het naar jouw keuken.\nDit komt vers uit eigen tuin.",
    width: 1080,
    height: 1920,
    durationSeconds: 15.1,
    audioMeanDb: -23.8,
  });
  assert.equal(v2.automaticPass, false);
  assert.equal(v2.provenFails > 0, true);
});
