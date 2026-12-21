import assert from "node:assert/strict";
import test from "node:test";
import { classifyChatDirectorIntent, planChatDirectorTurn } from "./studio-chat-director";
import { speakerSliceCrop } from "./studio-live-speaker-binding";
import { classifyMusicIntent, musicAdjustmentNeedsGeneration } from "./studio-music-intent";
import {
  elevenLabsLibraryShareAllowed,
  libraryTrackFromAsset,
  publicVideoDoesNotGrantReuse,
  rightsForOwnerGeneratedTrack,
} from "./studio-music-library-rights";
import { postLipsyncQc } from "./studio-live-qc";

test("owner generated christmas music stays private without written library permission", () => {
  assert.equal(elevenLabsLibraryShareAllowed(false), false);
  const rights = rightsForOwnerGeneratedTrack({ provider: "elevenlabs", commercialVideoAllowed: false });
  assert.equal(rights.sharedCatalog, false);
  assert.equal(rights.ownerReusable, true);
  assert.equal(rights.status, "OWNER_REUSABLE");
  assert.equal(publicVideoDoesNotGrantReuse(), true);
});

test("library tracks need a real preview before they can be selected", () => {
  const missing = libraryTrackFromAsset({
    id: "a",
    title: "Caribbean Christmas",
    description: "",
    previewUrl: null,
    durationSeconds: 42,
    origin: "generated",
    family: "music",
  });
  assert.equal(missing?.selectable, false);
  const playable = libraryTrackFromAsset({
    id: "b",
    title: "Caribbean Christmas",
    description: "Gekozen kerstmuziek",
    previewUrl: "https://example.com/fase512-music-b.mp3",
    durationSeconds: 42,
    origin: "generated",
    family: "music",
  });
  assert.equal(playable?.selectable, true);
  assert.equal(playable?.reusable, true);
  assert.equal(playable?.rights, "Alleen eigen gebruik");
});

test("saved music and volume requests stay on the music path", () => {
  assert.equal(classifyMusicIntent("Gebruik dezelfde muziek als mijn vorige video."), "KEEP_EXISTING_MUSIC");
  assert.equal(classifyMusicIntent("Gebruik het nummer dat ik net heb opgeslagen."), "SELECT_LIBRARY_MUSIC");
  assert.equal(classifyMusicIntent("Ik wil een nieuwe kerstreggae."), "GENERATE_NEW_MUSIC");
  assert.equal(classifyMusicIntent("Maak de muziek vrolijker."), "GENERATE_NEW_MUSIC");
  assert.equal(musicAdjustmentNeedsGeneration("ducking"), false);
  const volume = planChatDirectorTurn({ message: "Maak de muziek zachter tijdens het praten." });
  assert.equal(volume.changesMusicOnly, true);
  assert.equal(volume.paidGenerationAllowed, false);
  assert.equal(classifyChatDirectorIntent("Akkoord, zet klaar"), "accept_prepare");
});

test("two-person lipsync crops the speaking side and missing lipsync url is allowed only before the call", () => {
  const crop = speakerSliceCrop({ width: 1024, height: 1536, speaker: "DESIGNER", characters: ["DESIGNER", "Rasta"] });
  assert.ok(crop);
  assert.equal(crop!.left, 0);
  assert.ok(crop!.width < 600);
  const before = postLipsyncQc({
    id: "ep3-plant",
    speaker: "DESIGNER",
    speech: "Rasta",
    lipsync: true,
    characters: ["DESIGNER", "Rasta"],
    prompt: "adult",
  }, { requireUrl: false });
  assert.equal(before.some((finding) => finding.verdict === "fail"), false);
});
