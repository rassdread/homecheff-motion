import assert from "node:assert/strict";
import { test } from "node:test";
import { legacyChatExecution } from "@/lib/studio-chat-execution";
import { chatOwnedMontageRequest, localMontageSupportsRequest } from "@/lib/studio-owned-montage";
import { planGenericLiveShots } from "@/lib/studio-live-generic-plan";
import { liveProductionWantsNewMusic } from "@/lib/studio-music-intent";

test("legacy checkout refuses different deliverables, unhandled sources and fixed output it cannot honour", () => {
  assert.equal(legacyChatExecution(["Maak vijftien seconden instrumentale muziek zonder zang."]).blocked, "DELIVERABLE_UNAVAILABLE");
  assert.equal(legacyChatExecution(["Maak een geluidseffect van een dichtslaande deur."]).blocked, "DELIVERABLE_UNAVAILABLE");
  assert.equal(legacyChatExecution(["Maak een voice-over: welkom bij HomeCheff."]).blocked, "DELIVERABLE_UNAVAILABLE");
  assert.equal(legacyChatExecution(["Animeer de foto tot een video van vijf seconden, zonder stem of muziek."], 1).blocked, "SOURCE_HANDOFF_UNAVAILABLE");
  assert.equal(legacyChatExecution(["Maak een video van acht seconden, 16:9."]).blocked, "EXACT_OUTPUT_UNAVAILABLE");
  assert.equal(legacyChatExecution(["Maak een video."], 1).blocked, "SOURCE_HANDOFF_UNAVAILABLE");
  assert.equal(legacyChatExecution(["Maak een video van dertig seconden zonder branding."]).blocked, "EXACT_OUTPUT_UNAVAILABLE");
});

test("public chat can quote multi-scene live productions at the requested duration", () => {
  const eight = legacyChatExecution(["Maak een video van acht seconden, 9:16."]);
  assert.equal("blocked" in eight, false);
  if (!("blocked" in eight)) {
    assert.equal(eight.plan.shots.reduce((sum, shot) => sum + shot.seconds, 0), 8);
    assert.equal(eight.quote.priced, true);
    assert.ok(eight.quote.totalHc > 0);
  }
  const commercial = legacyChatExecution(["Maak een commercial van 30 seconden, 9:16."]);
  assert.equal("blocked" in commercial, false);
  if (!("blocked" in commercial)) {
    assert.ok(commercial.plan.shots.length >= 2);
    assert.equal(commercial.plan.shots.reduce((sum, shot) => sum + shot.seconds, 0), 30);
    assert.equal(liveProductionWantsNewMusic(["Maak een commercial van 30 seconden, 9:16."]), true);
  }
  const story = planGenericLiveShots({ messages: ["Maak een verhaal van 60 seconden over een bakker in de tuin."] });
  assert.ok(story.shots.length >= 2);
  assert.equal(story.shots.reduce((sum, shot) => sum + shot.seconds, 0), 60);
  const withCharacter = legacyChatExecution(
    ["Maak een commercial van 15 seconden met Bakker."],
    [{ kind: "character", id: "baker", name: "Bakker" }],
    null,
    [{ id: "baker", name: "Bakker" }],
  );
  assert.equal("blocked" in withCharacter, false);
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
