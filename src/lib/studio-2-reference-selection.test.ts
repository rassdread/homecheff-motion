import assert from "node:assert/strict";
import test from "node:test";
import { attachCharacterReference } from "@/lib/studio-2-character";
import { APPLICATION_ADDITIONAL_IMAGE_CAP, attachEditImages, rankCharacterReferences } from "@/lib/studio-2-reference-selection";
import { lipsyncArticulationPasses, lipsyncMouthMoved, lipsyncSourceSuitable, speechWithoutMouthMovement, prepareProvenViduSpeech } from "@/lib/studio-2-customer-direction";
import { actingPromptForCharacter, commitActingPreference, readActingRemark } from "@/lib/studio-2-acting-profile";
import { partitionGenerationSpend } from "@/lib/comedy-cinematic-budget";
import { filesSent, correctionPlates } from "@/lib/comedy-correction-payload";

test("keeps each character's photographs separate and drops extras past the limit", () => {
  const rasta = attachCharacterReference("", {
    role: "outfit",
    imageUrl: "http://127.0.0.1/rasta-shirt.png",
    storageKey: "shirt",
    label: "olive shirt",
  });
  const rastaHair = attachCharacterReference(rasta, {
    role: "style",
    imageUrl: "http://127.0.0.1/rasta-hair.png",
    storageKey: "hair",
    label: "Kapsel",
  });
  const cheff = attachCharacterReference("", {
    role: "outfit",
    imageUrl: "http://127.0.0.1/cheff-apron.png",
    storageKey: "apron",
    label: "green apron",
  });
  const ranked = rankCharacterReferences({
    characters: [
      { id: "rasta", name: "Rasta", referenceImageUrl: "http://127.0.0.1/rasta.png", referenceNotes: rastaHair },
      { id: "cheff", name: "CHEFF", referenceImageUrl: "http://127.0.0.1/cheff.png", referenceNotes: cheff },
    ],
    intent: "full_body",
    maxAdditional: 2,
  });
  assert.equal(ranked.primaryCharacterId, "rasta");
  assert.deepEqual(ranked.kept.map((row) => row.url), [
    "http://127.0.0.1/cheff.png",
    "http://127.0.0.1/rasta-shirt.png",
  ]);
  assert.equal(ranked.kept.some((row) => row.characterId === "cheff" && row.url.includes("rasta")), false);
  assert.equal(ranked.omitted.some((row) => row.semantic === "hair"), true);
  assert.equal(ranked.kept.some((row) => row.url === "http://127.0.0.1/rasta.png"), false);
});

test("a body photograph stays in the provider payload when the cap is full", () => {
  let notes = "";
  for (const row of [
    { role: "clothing" as const, imageUrl: "http://127.0.0.1/shirt.png", label: "Kleding" },
    { role: "hair" as const, imageUrl: "http://127.0.0.1/hair.png", label: "Kapsel" },
    { role: "body" as const, imageUrl: "http://127.0.0.1/body.png", label: "Lichaamsbouw" },
    { role: "accessories" as const, imageUrl: "http://127.0.0.1/pin.png", label: "Accessoire" },
    { role: "location" as const, imageUrl: "http://127.0.0.1/garden.png", label: "Tuin" },
  ]) {
    notes = attachCharacterReference(notes, { ...row, storageKey: row.label });
  }
  const ranked = rankCharacterReferences({
    characters: [{ id: "cheff", name: "CHEFF", referenceImageUrl: "http://127.0.0.1/face.png", referenceNotes: notes }],
    intent: "close_up",
    maxAdditional: 2,
  });
  const attached = attachEditImages({ primaryUrl: "http://127.0.0.1/face.png", ranked, cap: APPLICATION_ADDITIONAL_IMAGE_CAP });
  assert.equal(attached.additional.some((item) => item.url === "http://127.0.0.1/body.png"), true);
  assert.equal(attached.additional.some((item) => item.url === "http://127.0.0.1/garden.png"), true);
  assert.equal(attached.missing.length, 0);
  assert.equal(attached.proposedBody, false);
});

test("a portrait without a body image is not stored as a body", () => {
  const ranked = rankCharacterReferences({
    characters: [{ id: "cheff", name: "CHEFF", referenceImageUrl: "http://127.0.0.1/face.png", referenceNotes: "" }],
  });
  const attached = attachEditImages({ primaryUrl: "http://127.0.0.1/face.png", ranked, cap: 4 });
  assert.equal(attached.proposedBody, true);
  assert.equal(attached.additional.some((item) => item.semantic === "body"), false);
});

test("a finished lipsync without a moving mouth does not pass", () => {
  assert.equal(lipsyncArticulationPasses({ providerCompleted: true, mouthChanged: false }), false);
  assert.equal(lipsyncArticulationPasses({ providerCompleted: true, mouthChanged: true }), true);
  const wide = lipsyncSourceSuitable({ faceHeightPx: 312, headTurn: 0.7, mouthCornersVisible: false, motionIntensity: 0.4, lowerFaceVisible: true });
  assert.equal(wide.passed, false);
  const close = lipsyncSourceSuitable({ faceHeightPx: 568, headTurn: 0.1, mouthCornersVisible: true, motionIntensity: 0.2, lowerFaceVisible: true });
  assert.equal(close.passed, true);
  assert.equal(lipsyncMouthMoved({ mouthDifference: 6.25, stableDifference: 6.22 }), false);
  assert.equal(lipsyncMouthMoved({ mouthDifference: 22.8, stableDifference: 0.9 }), true);
});

test("an acting remark steers one character and waits for confirmation", () => {
  const dry = readActingRemark("Maak mijn reactie iets droger.");
  assert.equal(dry?.scope, "film");
  assert.match(dry?.prompt ?? "", /one-sided smile/);
  const habit = readActingRemark("Ik beweeg normaal veel rustiger.");
  assert.equal(habit?.scope, "character");
  assert.equal(habit?.confirmed, false);
  const scene = readActingRemark("In deze scène is die glimlach overdreven.");
  assert.equal(scene?.scope, "scene");
  const stored = commitActingPreference({ characterId: "sergio", remark: habit, confirmed: false, store: {} });
  assert.deepEqual(stored, {});
  const kept = commitActingPreference({
    characterId: "sergio",
    remark: readActingRemark("Bewaar dit. Ik beweeg normaal veel rustiger."),
    confirmed: true,
    store: {},
  });
  assert.match(actingPromptForCharacter(kept, "sergio"), /smaller steps/);
  assert.equal(actingPromptForCharacter(kept, "rasta"), "");
  const prompted = prepareProvenViduSpeech({ imageRef: "still", audioRef: null, prompt: "Die glimlach is overdreven." });
  assert.match(prompted.motion.prompt, /restrained smile/);
  assert.equal(speechWithoutMouthMovement({ speech: "tomaatjes", lipsync: "none", camera: "wide" }), true);
  assert.equal(speechWithoutMouthMovement({ speech: "tomaatjes", lipsync: "offscreen", camera: "wide" }), false);
});

test("failed generations stay out of the paid total", () => {
  const split = partitionGenerationSpend([
    { id: "plate-429", usd: null, outcome: "failed" },
    { id: "lipsync-invalid", usd: 0, outcome: "failed" },
    { id: "replaced-plate", usd: 0.28, outcome: "unused" },
    { id: "kept-motion", usd: 0.325 },
  ]);
  assert.equal(split.failed.length, 2);
  assert.equal(split.unused.length, 1);
  assert.equal(split.paidUsd, 0.325);
  assert.equal(split.failedUsd, 0);
});

test("the CHEFF correction sends the full body once, not as a second plate", () => {
  const files = filesSent(correctionPlates["cheff-speaking-plate"].images);
  assert.deepEqual(files, [
    "phase4f4n/cheff-original.png",
    "phase4f4n/cheff-neutral-master.png",
    "phase4f4l/garden.png",
  ]);
  assert.equal(correctionPlates["rasta-basket-plate"].images.some((item) => item.file.endsWith("rasta-neutral-master.png") && item.role === "body"), true);
});
