import assert from "node:assert/strict";
import test from "node:test";
import { characterPreparation, customerPreparationLabel, selectStoredReferences } from "@/lib/character-preparation";
import { selectShotReferences } from "@/lib/studio-pose-reference-selection";
import { assessDutchPunchlineTiming, CHEFF_PUNCHLINE_RHUBARB_CUES, CHEFF_PUNCHLINE_USED_SHAPES } from "@/server/facial/cheff-punchline";
import { RHUBARB_SHAPES, jawOpenAmount } from "@/server/facial/rhubarb-shapes";

test("preparation reads stored files and does not invent an edit price", () => {
  const result = characterPreparation({
    referenceImageUrl: "https://studio.example/cheff.png",
    voiceEnabled: true,
    voiceProfile: "victor",
    mouthClosedAssetUrl: "",
    mouthSmallAssetUrl: "",
    mouthMediumAssetUrl: "",
    mouthWideAssetUrl: "",
    clothing: "groen schort",
    references: [
      { id: "1", role: "face", imageUrl: "https://studio.example/front.png", storageKey: "front", label: "Vooraanzicht", uploadedAt: "", status: "active" },
      { id: "2", role: "style", imageUrl: "https://studio.example/garden.png", storageKey: "garden", label: "Tuin", uploadedAt: "", status: "active" },
    ],
  });
  assert.equal(result.imageGenerationHc, 12);
  assert.equal(result.imageEditPurchasable, false);
  assert.equal(result.viewpoints, 1);
  assert.equal(result.parts.find((part) => part.id === "speech")?.state, "missing");
  assert.equal(result.parts.find((part) => part.id === "voice")?.state, "available");
});

test("speech preparation stays unapproved until a reference is explicitly approved", () => {
  const missing = customerPreparationLabel({
    hasPortrait: true,
    speechRequested: true,
    approvedSpeechReference: false,
    needsReview: false,
  });
  assert.equal(missing.nl, "Aanvullende voorbereiding nodig");
  const motion = customerPreparationLabel({
    hasPortrait: true,
    speechRequested: false,
    approvedSpeechReference: false,
    needsReview: false,
  });
  assert.equal(motion.nl, "Geschikt voor beweging");
});

test("a dialogue sends the speaking reference and leaves the other views out", () => {
  const selected = selectStoredReferences({
    limit: 2,
    uses: ["original_identity", "speaking"],
    references: [
      { label: "Originele identiteit", url: "identity" },
      { label: "Spreekreferentie", url: "speak" },
      { label: "Luisterreferentie", url: "listen" },
      { label: "Vooraanzicht", url: "front" },
      { label: "Blij", url: "happy" },
    ],
  });
  assert.deepEqual(selected.kept.map((item) => item.url), ["identity", "speak"]);
  assert.equal(selected.omitted, 0);
});

test("a shot keeps one prepared image for Vidu and drops the garden", () => {
  const selected = selectShotReferences({
    pose: "front",
    preparedImageUrl: "https://studio.example/plate.png",
    references: [
      { characterId: "cheff", semantic: "face", url: "https://studio.example/front.png", label: "Vooraanzicht" },
      { characterId: "cheff", semantic: "accessory", url: "https://studio.example/garden.png", label: "Tuin" },
      { characterId: "rasta", semantic: "additional_character", url: "https://studio.example/rasta.png", label: "Rasta" },
    ],
  });
  assert.deepEqual(selected.viduImageToVideo, ["https://studio.example/plate.png"]);
  assert.equal(selected.viduReferenceToVideo, "disabled");
  assert.equal(selected.sceneImages.some((ref) => ref.label === "Tuin"), false);
  assert.equal(selected.sceneImages.some((ref) => ref.characterId === "rasta"), true);
});

test("the punchline cues name seven shapes and leave G and H unused", () => {
  assert.equal(RHUBARB_SHAPES.length, 9);
  assert.deepEqual([...CHEFF_PUNCHLINE_USED_SHAPES], ["A", "B", "C", "D", "E", "F", "X"]);
  assert.equal(jawOpenAmount("X"), 0);
  assert.equal(jawOpenAmount("A"), 0);
  assert.equal(jawOpenAmount("D") > jawOpenAmount("B"), true);
  const issues = assessDutchPunchlineTiming(CHEFF_PUNCHLINE_RHUBARB_CUES);
  assert.equal(issues.some((issue) => issue.code === "missed-bilabial"), true);
  assert.equal(issues.some((issue) => issue.code === "english-acoustic-model"), true);
});
