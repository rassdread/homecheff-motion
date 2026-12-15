import assert from "node:assert/strict";
import test from "node:test";
import { getAllMotionActionPresets } from "@/lib/motion-action-presets";
import { listPresetInputConfigurations, resolvePresetInputConfiguration } from "@/lib/motion-preset-input-config";
import { attachCharacterReference } from "@/lib/studio-2-character";
import { APPLICATION_ADDITIONAL_IMAGE_CAP, rankCharacterReferences } from "@/lib/studio-2-reference-selection";

test("every creative preset has one input contract", () => {
  const presets = getAllMotionActionPresets();
  const rows = listPresetInputConfigurations();
  assert.equal(rows.length, presets.length);
  assert.equal(new Set(rows.map((row) => row.presetId)).size, rows.length);
  assert.equal(rows.every((row) => row.slots.some((slot) => slot.required)), true);
  assert.equal(rows.every((row) => row.slots.every((slot) => slot.role !== "START_FRAME")), true);
  const withOptional = rows.filter((row) => row.slots.some((slot) => !slot.required));
  assert.ok(withOptional.length >= 60);
});

test("red carpet, scoring and celebration keep their own optional inputs", () => {
  const carpet = resolvePresetInputConfiguration(getAllMotionActionPresets().find((row) => row.id === "red_carpet_moment")!);
  const score = resolvePresetInputConfiguration(getAllMotionActionPresets().find((row) => row.id === "score_goal")!);
  const celebrate = resolvePresetInputConfiguration(getAllMotionActionPresets().find((row) => row.id === "goal_celebration")!);
  const product = resolvePresetInputConfiguration(getAllMotionActionPresets().find((row) => row.id === "product_showcase")!);
  for (const row of [carpet, score, celebrate]) {
    assert.equal(row.slots.find((slot) => slot.id === "primary")?.required, true);
    assert.equal(row.slots.find((slot) => slot.id === "second")?.required, false);
    assert.equal(row.slots.find((slot) => slot.id === "place")?.role, "ENVIRONMENT_REFERENCE");
    assert.equal(row.slots.find((slot) => slot.id === "clothing")?.role, "CLOTHING_REFERENCE");
  }
  assert.match(score.intendedResult, /doel/);
  assert.doesNotMatch(celebrate.intendedResult, /schiet zelf/);
  assert.equal(product.slots.find((slot) => slot.required)?.role, "PRODUCT_REFERENCE");
  assert.equal(product.slots.some((slot) => slot.id === "primary" && slot.required), false);
});

test("a second person stays ahead of optional details when the image cap is reached", () => {
  let notes = "";
  for (const row of [
    { role: "outfit" as const, imageUrl: "http://127.0.0.1/shirt.png", label: "Kleding" },
    { role: "style" as const, imageUrl: "http://127.0.0.1/hair.png", label: "Kapsel" },
    { role: "style" as const, imageUrl: "http://127.0.0.1/body.png", label: "Lichaam" },
    { role: "style" as const, imageUrl: "http://127.0.0.1/pin.png", label: "Accessoire" },
    { role: "face" as const, imageUrl: "http://127.0.0.1/face.png", label: "Gezicht" },
  ]) {
    notes = attachCharacterReference(notes, { ...row, storageKey: row.label });
  }
  const ranked = rankCharacterReferences({
    maxAdditional: APPLICATION_ADDITIONAL_IMAGE_CAP,
    characters: [
      { id: "a", name: "A", referenceImageUrl: "http://127.0.0.1/a.png", referenceNotes: notes },
      { id: "b", name: "B", referenceImageUrl: "http://127.0.0.1/b.png", referenceNotes: "" },
    ],
  });
  assert.equal(ranked.primaryCharacterId, "a");
  assert.equal(ranked.kept[0]?.semantic, "additional_character");
  assert.equal(ranked.kept[0]?.url, "http://127.0.0.1/b.png");
  assert.ok(ranked.kept.length <= APPLICATION_ADDITIONAL_IMAGE_CAP);
  assert.equal(ranked.omitted.length > 0, true);
  assert.equal(ranked.kept.some((row) => row.characterId === "b" && row.semantic === "clothing"), false);
});
