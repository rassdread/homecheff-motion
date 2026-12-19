import assert from "node:assert/strict";
import test from "node:test";
import { actingProfilePrompt, commitActingPreference, readActingRemark, savedActingForCharacter, SERGIO_ACTING_PROFILE } from "@/lib/studio-2-acting-profile";
import { dialogueIntelligibility } from "@/lib/studio-2-audio-intelligibility";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import { outfitDifferences, outfitStays, selectOutfit, type GarmentOutfit } from "@/lib/studio-2-outfit-lock";
import { VISUAL_QC } from "@/lib/studio-2-visual-qc";

const polo: GarmentOutfit = {
  id: "garden",
  name: "Sergio",
  top: "dark polo with two white stripes",
  trousers: "grey washed jeans",
  shoes: "black shoes with black soles",
  color: "dark navy and grey",
  material: "cotton polo, denim",
  pattern: "plain",
  trim: "two white stripes on collar and sleeves",
  logos: "none",
  accessories: "none",
  hair: "short curly",
  facialHair: "short beard",
};

test("an acting remark stays off other characters until it is confirmed", () => {
  const remark = readActingRemark("Ik beweeg normaal veel rustiger.");
  assert.equal(remark?.scope, "character");
  assert.equal(remark?.confirmed, false);
  const stored = commitActingPreference({ characterId: "sergio", remark, confirmed: false, store: {} });
  assert.deepEqual(stored, {});
  const saved = commitActingPreference({ characterId: "sergio", remark, confirmed: true, store: {} });
  assert.equal(saved.rasta, undefined);
  assert.match(saved.sergio?.prompt ?? "", /smaller steps/);
  assert.equal(readCustomerIntent("Die glimlach is overdreven.").workflow, "edit_video");
  assert.match(actingProfilePrompt(SERGIO_ACTING_PROFILE), /no wide smile/i);
  assert.match(savedActingForCharacter({ id: "sergio", name: "Sergio" }), /founder of HomeCheff/);
  assert.equal(savedActingForCharacter({ id: "rasta", name: "Rasta" }), "");
  assert.equal(savedActingForCharacter({ id: "cheff", name: "CHEFF" }), "");
});

test("a scene note does not become a lasting preference", () => {
  const remark = readActingRemark("Maak in deze scène mijn reactie iets droger.");
  assert.equal(remark?.scope, "scene");
  const stored = commitActingPreference({ characterId: "sergio", remark, confirmed: true, store: {} });
  assert.deepEqual(stored, {});
});

test("clothes and dialogue levels are checked without a new generation", () => {
  assert.deepEqual(outfitDifferences(polo, { trousers: "dark blue jeans", shoes: "white soles" }), ["trousers", "shoes"]);
  assert.equal(outfitStays({ previousId: "garden", nextId: "garden", scriptedChange: false }), true);
  assert.equal(outfitStays({ previousId: "garden", nextId: "kitchen", scriptedChange: false }), false);
  assert.equal(selectOutfit([polo], "kitchen"), null);
  const levels = dialogueIntelligibility([
    { id: "surprise", lufs: -28.9 },
    { id: "punch", lufs: -13.9 },
    { id: "grown", lufs: -17.6 },
  ]);
  assert.equal(levels.passed, false);
  assert.deepEqual(levels.quiet, ["surprise"]);
  assert.equal(VISUAL_QC.find((item) => item.id === "rhythm")?.automatic, false);
  assert.equal(VISUAL_QC.find((item) => item.id === "dialogue-level")?.automatic, true);
});
