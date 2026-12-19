import assert from "node:assert/strict";
import test from "node:test";
import { resolveAcceptanceMedia } from "@/lib/studio-acceptance-media";

test("acceptance media only serves the recovered comedy filenames", () => {
  const dir = "/private/comedy-acceptance";
  assert.equal(resolveAcceptanceMedia(dir, "montage-v2.mp4")?.mime, "video/mp4");
  assert.equal(resolveAcceptanceMedia(dir, "montage-v3.mp4")?.mime, "video/mp4");
  assert.equal(resolveAcceptanceMedia(dir, "opening-compare.mp4")?.mime, "video/mp4");
  assert.equal(resolveAcceptanceMedia(dir, "clean-v2.mp4")?.mime, "video/mp4");
  assert.equal(resolveAcceptanceMedia(dir, "pronunciation.mp3")?.mime, "audio/mpeg");
  assert.equal(resolveAcceptanceMedia(dir, "../montage-v2.mp4"), null);
  assert.equal(resolveAcceptanceMedia(dir, "montage-v2.mp4/../../secret"), null);
  assert.equal(resolveAcceptanceMedia(dir, "f4a-original-still.png")?.file, "/private/comedy-acceptance/phase4f4a/original-cheff-still.png");
  assert.equal(resolveAcceptanceMedia(dir, "f4g-rasta-local.mp4")?.file, "/private/comedy-acceptance/phase4f4g/rasta-local.mp4");
  assert.equal(resolveAcceptanceMedia(dir, "f4h-tracks.mp4")?.file, "/private/comedy-acceptance/phase4f4h/tracks.mp4");
  assert.equal(resolveAcceptanceMedia(dir, "f4i-speaker-mask.mp4")?.file, "/private/comedy-acceptance/phase4f4i/speaker-mask.mp4");
  assert.equal(resolveAcceptanceMedia(dir, "f4j-timing.mp4")?.file, "/private/comedy-acceptance/phase4f4j/timing-preview.mp4");
  assert.equal(resolveAcceptanceMedia(dir, "f4j-cheff-audio.mp3")?.mime, "audio/mpeg");
  assert.equal(resolveAcceptanceMedia(dir, "f4k-sync.mp4")?.file, "/private/comedy-acceptance/phase4f4k/cheff-sync.mp4");
  assert.equal(resolveAcceptanceMedia(dir, "f4l-hat.png")?.file, "/private/comedy-acceptance/phase4f4l/hat.png");
  assert.equal(resolveAcceptanceMedia(dir, "f4m-cheff-face.png")?.file, "/private/comedy-acceptance/phase4f4m/cheff-face.png");
  assert.equal(resolveAcceptanceMedia(dir, "f4n-cheff-original.png")?.file, "/private/comedy-acceptance/phase4f4n/cheff-original.png");
  assert.equal(resolveAcceptanceMedia(dir, "sergio-wall-full.jpg")?.file, "/private/comedy-acceptance/sergio-references/HomeCheff-Sergio-wall-full.jpg");
  assert.equal(resolveAcceptanceMedia(dir, "sergio-face-close.jpg")?.file, "/private/comedy-acceptance/sergio-references/HomeCheff-Sergio-face-close.jpg");
  assert.equal(resolveAcceptanceMedia(dir, "journey-canary.png")?.mime, "image/png");
  assert.equal(resolveAcceptanceMedia(dir, "cheff-face-control.mp4"), null);
  assert.equal(resolveAcceptanceMedia("comedy-acceptance", "montage-v2.mp4"), null);
});
