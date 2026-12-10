import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildSceneMemoryContinuityPrompt, referenceNotesForPrompt } from "@/lib/studio-memory-prompt";
import type { SceneMemoryBundle } from "@/types/studio-memory-snapshots";

describe("studio-memory-prompt", () => {
  it("builds chef mascot continuity from memory bundle", () => {
    const bundle: SceneMemoryBundle = {
      characters: [
        {
          id: "chef",
          name: "Chef",
          role: "mascot",
          appearanceMemory: "White chef hat. Green HomeCheff apron. White mascot face. No skin tone.",
          personalityMemory: "Friendly. Energetic. Community focused.",
          continuityNotes: "",
          defaultClothing: "Green apron",
          defaultAccessories: "",
          visualKeywords: "clean, professional, approachable",
          referenceImageUrl: "https://example.com/chef.png",
          primaryReferenceImageId: "chef",
          referenceNotes: "",
          identityStrength: "strong",
          continuityStrength: "strong",
          worldProfileId: "world-1",
          worldProfileName: "HomeCheff Universe",
        },
      ],
      location: null,
      props: [],
      world: {
        id: "world-1",
        name: "HomeCheff Universe",
        description: "",
        visualStyle: "Warm brand promo",
        tone: "Friendly",
        continuityRules: "Always on-brand",
        continuityStrength: "strong",
      },
      continuityStrength: "strong",
    };

    const prompt = buildSceneMemoryContinuityPrompt(bundle);
    assert.match(prompt, /Chef mascot identity/i);
    assert.match(prompt, /chef hat/i);
    assert.match(prompt, /HomeCheff Universe/i);
    assert.match(prompt, /clean, professional, approachable/i);
  });

  it("keeps each character's clothing when several people share a scene", () => {
    const person = {
      role: "human" as const,
      appearanceMemory: "",
      personalityMemory: "",
      continuityNotes: "",
      defaultAccessories: "",
      visualKeywords: "",
      primaryReferenceImageId: "",
      referenceNotes: "",
      identityStrength: "strong",
      continuityStrength: "strong",
      worldProfileId: null,
      worldProfileName: null,
    };
    const bundle: SceneMemoryBundle = {
      characters: [
        {
          ...person,
          id: "human",
          name: "HomeCheff - Sergio",
          defaultClothing: "white polo",
          referenceImageUrl: "https://example.com/sergio.png",
        },
        {
          ...person,
          id: "rasta",
          name: "HomeCheff - Rasta",
          role: "mascot",
          defaultClothing: "olive shirt",
          referenceImageUrl: "https://example.com/rasta.png",
        },
      ],
      location: null,
      props: [],
      world: null,
      continuityStrength: "strong",
    };
    const prompt = buildSceneMemoryContinuityPrompt(bundle);
    assert.match(prompt, /Do not exchange outfits/);
    assert.match(prompt, /Clothing: white polo/);
    assert.match(prompt, /Clothing: olive shirt/);
    assert.equal(/white chef hat, branded apron/i.test(prompt), false);
  });

  it("does not send an archived reference of another character to the provider", () => {
    const notes =
      '[identity:refs]\n{"archive":[{"imageUrl":"https://example.com/old-chef.png","label":"Previous primary"}]}';
    assert.equal(referenceNotesForPrompt(notes), "");
    assert.equal(referenceNotesForPrompt("Primary lock is the wall portrait.\n" + notes), "Primary lock is the wall portrait.");
  });
});
