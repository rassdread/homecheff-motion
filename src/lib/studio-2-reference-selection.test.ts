import assert from "node:assert/strict";
import test from "node:test";
import { attachCharacterReference } from "@/lib/studio-2-character";
import { rankCharacterReferences } from "@/lib/studio-2-reference-selection";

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
