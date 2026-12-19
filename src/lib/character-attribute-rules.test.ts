import assert from "node:assert/strict";
import test from "node:test";
import { foreignTraits, traitBelongsToCharacter, type OwnedTrait } from "./character-attribute-rules";

const traits: OwnedTrait[] = [
  { ownerId: "chef", label: "white chef hat", class: "permanent_identity" },
  { ownerId: "chef", label: "green apron", class: "temporary_clothing" },
  { ownerId: "locks", label: "long dreadlocks", class: "permanent_identity" },
  { ownerId: "locks", label: "mini chef hat", class: "forbidden_accessory" },
  { ownerId: "scene", label: "garden plants", class: "scene_prop" },
];

test("a permanent trait stays with its owner and a scene prop does not", () => {
  const hat = traits[0];
  const plants = traits[4];
  if (!hat || !plants) throw new Error("fixture missing");
  assert.equal(traitBelongsToCharacter(hat, "chef"), true);
  assert.equal(traitBelongsToCharacter(hat, "locks"), false);
  assert.equal(traitBelongsToCharacter(plants, "locks"), false);
});

test("another character's hat and a scene prop are foreign on this character", () => {
  const foreign = foreignTraits({
    characterId: "locks",
    observedLabels: ["mini chef hat", "garden plants", "long dreadlocks"],
    traits,
  });
  assert.deepEqual(foreign.map((trait) => trait.label), ["mini chef hat", "garden plants"]);
});

test("a character does not receive another character's permanent trait", () => {
  const foreign = foreignTraits({
    characterId: "locks",
    observedLabels: ["white chef hat"],
    traits,
  });
  assert.equal(foreign.length, 1);
  assert.equal(foreign[0]?.ownerId, "chef");
});
