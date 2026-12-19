import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import {
  LICENSED_MUSIC_PAGE,
  licensedMarketplaceUpload,
  ownMusicRightsFromDraft,
} from "@/lib/photo-video/audio";
import { toDraftCompositionMeta } from "@/lib/photo-video/draft-storage";
import { createPhotoVideoComposition } from "@/lib/photo-video/composition";

describe("licensed music bridge", () => {
  it("keeps marketplace music as a user statement and does not buy or generate it", () => {
    assert.equal(licensedMarketplaceUpload(false).ok, false);
    const accepted = licensedMarketplaceUpload(true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    assert.equal(accepted.rights.statement, "user_declared");
    assert.equal(accepted.rights.verified, false);
    assert.equal(ownMusicRightsFromDraft({ ...accepted.rights, verified: true })?.verified, false);
    assert.equal(LICENSED_MUSIC_PAGE, "https://elevenlabs.io/music");
    assert.equal(LICENSED_MUSIC_PAGE.includes("/v1/"), false);

    const composition = createPhotoVideoComposition({
      audio: {
        kind: "ownMusic",
        startSeconds: 0,
        durationSeconds: 30,
        trackDurationSeconds: 90,
        volume: 0.8,
        fileName: "licensed.mp3",
        rights: accepted.rights,
      },
    });
    const stored = toDraftCompositionMeta(composition);
    assert.equal(stored.audio.kind, "ownMusic");
    if (stored.audio.kind !== "ownMusic") return;
    assert.equal(stored.audio.rights?.verified, false);
    const again = toDraftCompositionMeta(
      createPhotoVideoComposition({
        audio: {
          kind: "ownMusic",
          startSeconds: 4,
          durationSeconds: 30,
          trackDurationSeconds: 90,
          volume: 0.8,
          fileName: "licensed.mp3",
          rights: stored.audio.kind === "ownMusic" ? stored.audio.rights : undefined,
        },
      })
    );
    assert.equal(again.audio.kind, "ownMusic");
    if (again.audio.kind === "ownMusic") assert.equal(again.audio.rights?.origin, "licensed_marketplace");

    const composer = fs.readFileSync("src/components/photo-video/photo-video-composer.tsx", "utf8");
    const exporter = fs.readFileSync("src/lib/photo-video/export-local.ts", "utf8");
    assert.equal(/api\.elevenlabs\.io|\/v1\/music|music_generation/.test(composer), false);
    assert.equal(/api\.elevenlabs\.io|\/v1\/music|music_generation/.test(exporter), false);
    assert.match(composer, /px4a-audio-licensed/);
    assert.match(composer, /min-h-11/);
  });
});
