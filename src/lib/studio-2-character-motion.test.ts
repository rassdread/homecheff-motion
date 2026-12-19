import assert from "node:assert/strict";
import test from "node:test";
import { parseCharacterReferencesBundle } from "@/lib/studio-character-canonical-references";
import {
  attachCharacterReference,
  defaultLook,
  parseCharacterLooks,
  upsertCharacterLook,
} from "@/lib/studio-2-character";
import { buildCharacterImg2VideoRequest } from "@/lib/studio-2-character-motion";

test("a named look stays on the character and does not replace the saved default until asked", () => {
  const saved = upsertCharacterLook("", {
    id: "sport",
    name: "Sport",
    clothing: "voetbalshirt",
    hair: "kort",
    accessories: "",
    isDefault: false,
  });
  const withDefault = upsertCharacterLook(saved, {
    id: "standard",
    name: "Standaard",
    clothing: "zakelijk jasje",
    hair: "",
    accessories: "",
    isDefault: true,
  });
  assert.equal(defaultLook(withDefault)?.clothing, "zakelijk jasje");
  assert.equal(parseCharacterLooks(withDefault).looks.some((look) => look.name === "Sport"), true);
});

test("a clothing photograph is stored as a reference and a rejected image stays archived", () => {
  const notes = attachCharacterReference("extra-foto: http://127.0.0.1:3100/icon-192.png", {
    role: "outfit",
    imageUrl: "http://127.0.0.1:3100/icon-192.png",
    storageKey: "shirt",
    label: "olive shirt",
  });
  const parsed = parseCharacterReferencesBundle(notes);
  assert.equal(parsed.bundle.supporting[0]?.role, "outfit");
  assert.match(parsed.humanNotes, /extra-foto/);
  assert.equal(parsed.bundle.supporting.filter((ref) => ref.status === "archived").length, 0);
});

test("img2video keeps one plate and does not attach a second character photograph", () => {
  const rastaNotes = attachCharacterReference("", {
    role: "outfit",
    imageUrl: "http://127.0.0.1:3100/rasta-shirt.png",
    storageKey: "rasta-shirt",
    label: "olive shirt",
  });
  const rastaLooks = upsertCharacterLook("", {
    id: "rasta",
    name: "Standaard",
    clothing: "olive shirt, navy trousers",
    hair: "longer dreadlocks",
    accessories: "chef-hat pin",
    isDefault: true,
  });
  const request = buildCharacterImg2VideoRequest({
    plateUrl: "http://127.0.0.1:3100/prepared-plate.png",
    presetId: "red_carpet_moment",
    characters: [
      {
        id: "rasta",
        name: "Rasta",
        referenceImageUrl: "http://127.0.0.1:3100/rasta.png",
        referenceNotes: rastaNotes,
        appearanceMemory: rastaLooks,
      },
      {
        id: "cheff",
        name: "CHEFF",
        referenceImageUrl: "http://127.0.0.1:3100/cheff.png",
        defaultClothing: "green apron",
      },
    ],
  });
  assert.deepEqual(request.images, ["http://127.0.0.1:3100/prepared-plate.png"]);
  assert.equal(request.images.includes("http://127.0.0.1:3100/rasta-shirt.png"), false);
  assert.match(request.prompt, /Canonical action:/);
  assert.doesNotMatch(request.prompt, /https?:\/\//);
  assert.match(request.prompt, /olive shirt/);
  assert.match(request.prompt, /longer dreadlocks/);
  assert.match(request.prompt, /green apron/);
  assert.match(request.prompt, /not a measured visual lock/);
  const rasta = request.prompt.split("Stored preference for Rasta")[1]?.split("Stored preference for CHEFF")[0] ?? "";
  assert.equal(rasta.includes("green apron"), false);
  assert.equal(request.prompt.includes("founder of HomeCheff"), false);
});

test("Sergio's saved performance stays off the other people in the same shot", () => {
  const request = buildCharacterImg2VideoRequest({
    plateUrl: "http://127.0.0.1:3100/group.png",
    presetId: "red_carpet_moment",
    characters: [
      { id: "rasta", name: "Rasta", referenceImageUrl: "http://127.0.0.1:3100/rasta.png" },
      { id: "sergio", name: "Sergio", referenceImageUrl: "http://127.0.0.1:3100/sergio.png" },
      { id: "cheff", name: "CHEFF", referenceImageUrl: "http://127.0.0.1:3100/cheff.png" },
    ],
    requestText: "dance together",
  });
  assert.match(request.prompt, /Performance of Sergio only/);
  assert.match(request.prompt, /almost still/);
  assert.match(request.prompt, /no wide smile/i);
  assert.match(request.prompt, /Rasta keeps dancing smoothly/);
  assert.equal(request.images.length, 1);
});
