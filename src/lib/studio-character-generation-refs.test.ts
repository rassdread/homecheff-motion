import assert from "node:assert/strict";
import test from "node:test";
import { serializeCharacterReferenceNotes } from "@/lib/studio-character-canonical-references";
import {
  characterGenerationReferences,
  describeCharacterGenerationReferences,
} from "@/lib/studio-character-generation-refs";

const hairNotes = serializeCharacterReferenceNotes("Gekozen haarvariant.", {
  version: 1,
  primarySetAt: null,
  supporting: [
    {
      id: "hair",
      role: "style",
      imageUrl: "https://cdn.example/hair.png",
      storageKey: "hair",
      label: "longer dreadlocks only",
      uploadedAt: "2026-12-14T00:00:00.000Z",
      status: "active",
    },
    {
      id: "old",
      role: "outfit",
      imageUrl: "https://cdn.example/rejected.png",
      storageKey: "rejected",
      label: "rejected generation",
      uploadedAt: "2026-12-14T00:00:00.000Z",
      status: "archived",
    },
  ],
  archive: [],
});

test("a style variant stays a trait and the primary portrait stays the identity", () => {
  const refs = characterGenerationReferences({
    characters: [
      { id: "cheff", name: "CHEFF", referenceImageUrl: "https://cdn.example/cheff.png", referenceNotes: "" },
      { id: "rasta", name: "Rasta", referenceImageUrl: "https://cdn.example/rasta.png", referenceNotes: hairNotes },
    ],
    blockedUrls: ["https://cdn.example/scene.png"],
  });
  assert.equal(refs[0]?.binding, "identity");
  assert.equal(refs[0]?.name, "Rasta");
  assert.equal(refs[0]?.url, "https://cdn.example/rasta.png");
  assert.equal(refs[1]?.binding, "trait");
  assert.equal(refs[1]?.label, "longer dreadlocks only");
  assert.equal(refs[1]?.exactness, "SHOULD_MATCH");
  assert.equal(refs.some((ref) => ref.url.includes("rejected")), false);
  assert.equal(refs.some((ref) => ref.url.includes("scene")), false);
  assert.match(describeCharacterGenerationReferences(refs), /do not copy clothing/);
});

test("a library portrait URL remains an identity reference", () => {
  const refs = characterGenerationReferences({
    characters: [{ id: "cheff", name: "CHEFF", referenceImageUrl: "/api/studio/library/media/portrait", referenceNotes: "" }],
  });
  assert.equal(refs[0]?.url, "/api/studio/library/media/portrait");
});

test("a generated scene stored as a portrait is not sent as identity", () => {
  const refs = characterGenerationReferences({
    characters: [
      { id: "rasta", name: "Rasta", referenceImageUrl: "https://cdn.example/scene.png", referenceNotes: "" },
    ],
    blockedUrls: ["https://cdn.example/scene.png"],
  });
  assert.equal(refs.length, 0);
});
