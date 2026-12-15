import assert from "node:assert/strict";
import test from "node:test";
import {
  characterReadiness,
  localPublicPortraitPath,
  pronunciationNote,
  pronunciationPairs,
  readExtraReference,
  readPronunciation,
  referenceNoteWithExtra,
} from "./studio-2-character";

test("a portrait is an image reference, and mouth files are not lipsync approval", () => {
  const states = characterReadiness({
    referenceImageUrl: "http://127.0.0.1:3100/homecheff-globe-man.png",
    voiceEnabled: false,
    voiceProfile: "",
    mouthClosedAssetUrl: "",
    mouthSmallAssetUrl: "",
    mouthMediumAssetUrl: "",
    mouthWideAssetUrl: "",
  });
  assert.equal(states.includes("Geschikt voor afbeeldingen"), true);
  assert.equal(states.includes("Aanvullende voorbereiding beschikbaar"), true);
  assert.equal(states.some((state) => state.toLowerCase().includes("lipsync")), false);
});

test("pronunciation keeps the written line separate from the spoken hint", () => {
  const notes = pronunciationNote("Niet blowen!", "Niet blown!");
  assert.equal(readPronunciation(notes)?.written, "Niet blowen!");
  assert.deepEqual(pronunciationPairs(notes), [{ spoken: "Niet blowen!", audible: "Niet blown!" }]);
});

test("an extra photo stays a note on the same character", () => {
  const notes = referenceNoteWithExtra("vaste lokken", "http://127.0.0.1:3100/icon-192.png");
  assert.equal(readExtraReference(notes), "http://127.0.0.1:3100/icon-192.png");
  assert.match(notes, /vaste lokken/);
});

test("only a local public portrait path can be read", () => {
  const root = "/tmp/public";
  assert.equal(
    localPublicPortraitPath("http://127.0.0.1:3100/homecheff-globe-man.png", root),
    "/tmp/public/homecheff-globe-man.png",
  );
  assert.equal(localPublicPortraitPath("/icon-192.png", root), "/tmp/public/icon-192.png");
  assert.equal(localPublicPortraitPath("https://cdn.example/a.png", root), null);
  assert.equal(localPublicPortraitPath("//cdn.example/a.png", root), null);
  assert.equal(localPublicPortraitPath("http://127.0.0.1:3100/../secret.png", root), "/tmp/public/secret.png");
});
