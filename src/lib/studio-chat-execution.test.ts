import assert from "node:assert/strict";
import { test } from "node:test";
import { legacyChatExecution } from "@/lib/studio-chat-execution";
import { chatOwnedMontageRequest, localMontageSupportsRequest } from "@/lib/studio-owned-montage";

test("legacy checkout refuses different deliverables, unhandled sources and fixed output it cannot honour", () => {
  assert.equal(legacyChatExecution(["Maak vijftien seconden instrumentale muziek zonder zang."]).blocked, "DELIVERABLE_UNAVAILABLE");
  assert.equal(legacyChatExecution(["Animeer de foto tot een video van vijf seconden, zonder stem of muziek."], 1).blocked, "SOURCE_HANDOFF_UNAVAILABLE");
  assert.equal(legacyChatExecution(["Maak een video van acht seconden, 9:16."]).blocked, "EXACT_OUTPUT_UNAVAILABLE");
  assert.equal(legacyChatExecution(["Maak een video."], 1).blocked, "SOURCE_HANDOFF_UNAVAILABLE");
});

test("combined edits do not get silently downgraded to a free montage", () => {
  const montage = { videoAssetIds: ["owned-video"], audioAssetIds: [], message: "Monteer de bestaande video." };
  assert.equal(localMontageSupportsRequest(montage), true);
  assert.equal(localMontageSupportsRequest(montage,
    "Bewerk mijn bestaande video, behoud de beelden. Voeg Engelse ondertiteling, voice-over en muziek toe."), false);
  assert.equal(localMontageSupportsRequest({ ...montage, audioAssetIds: ["music"], message: "Monteer de bestaande video met muziek.\nAudio 1: muziek" }), true);
  assert.equal(localMontageSupportsRequest({ ...montage, message: "Monteer de bestaande video met muziek." }), false);
});

test("the chat sends only explicitly selected editing sources and fully supplied local layers", () => {
  const first = { id: "owned-one", kind: "video", role: "edit" };
  const second = { id: "owned-two", kind: "video", role: "edit" };
  const brief = ["Monteer de bestaande video."];
  assert.deepEqual(chatOwnedMontageRequest(brief, [first, second, first]), {
    videoAssetIds: ["owned-one", "owned-two"], audioAssetIds: [], message: brief[0],
  });
  assert.equal(chatOwnedMontageRequest(brief, [first, { ...second, role: "reference" }]), null);
  assert.equal(chatOwnedMontageRequest(brief, [first]), null);
  assert.equal(chatOwnedMontageRequest([...brief, "Behoud alle beelden en voeg Engelse ondertiteling en voice-over toe."], [first, second]), null);
  assert.equal(chatOwnedMontageRequest([...brief, "Maak hem korter."], [first, second]), null);
  assert.equal(chatOwnedMontageRequest([...brief, "Zonder branding."], [first, second]), null);
  const audio = { kind: "audio", id: "own-music" };
  assert.equal(chatOwnedMontageRequest(brief, [first, second, audio]), null);
  assert.deepEqual(chatOwnedMontageRequest([...brief, "Voeg muziek toe.\nAudio 1: muziek"], [first, audio])?.audioAssetIds, ["own-music"]);
});
