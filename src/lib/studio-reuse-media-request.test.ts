import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildStudioAiHomeIntentPlan } from "@/lib/studio-ai-home-intent";
import {
  applyReuseFieldChanges,
  buildReuseMediaTimeline,
  isReuseFollowUp,
  productionKeyOwnedBy,
  readReuseMediaAdjustment,
  requestsExistingMediaOnly,
  resolveReuseSubtitleText,
  reuseRequestsSubtitles,
  reuseRouteError,
} from "@/lib/studio-reuse-media-request";

const ACCEPTANCE =
  "Maak van deze bestaande beelden een korte verticale productvideo. Gebruik deze bestaande stemopname en muziek. Zet de muziek zachter tijdens het spreken, voeg ondertiteling en een HomeCheff-eindkaart toe. Genereer geen nieuwe beelden, stemmen of muziek.";

const CUSTOMER =
  "Maak van deze bestaande beelden een korte verticale productvideo. Gebruik deze bestaande stemopname en muziek, zet de muziek zachter tijdens spraak, voeg ondertiteling en een eindkaart toe. Genereer geen nieuwe media.";

const FOLLOW_UP =
  "Maak de muziek zachter en houd de eindkaart één seconde langer. Behoud de beelden en stem.";

describe("reuse existing media request", () => {
  it("keeps the customer acceptance on the free existing-media plan", () => {
    assert.equal(requestsExistingMediaOnly(ACCEPTANCE), true);
    const plan = buildStudioAiHomeIntentPlan({
      prompt: ACCEPTANCE,
      attachments: [{ kind: "media", id: "local-1", name: "foto.jpg" }],
    });
    assert.equal(plan.reuseExistingMedia, true);
    assert.equal(plan.free, true);
    assert.equal(plan.billingActionType, null);
    assert.equal(plan.recommendedPipeline, "photo_video");
    const customer = buildStudioAiHomeIntentPlan({
      prompt: CUSTOMER,
      attachments: [{ kind: "media", id: "local-2", name: "foto.jpg" }],
    });
    assert.equal(customer.reuseExistingMedia, true);
    assert.equal(customer.free, true);
    assert.equal(reuseRequestsSubtitles(CUSTOMER), true);
    const ducked = readReuseMediaAdjustment(CUSTOMER);
    assert.equal(ducked.musicVolume, undefined);
    assert.equal(ducked.endCardSeconds, undefined);
  });

  it("ducks on the first pass and applies both follow-up wishes together", () => {
    const first = readReuseMediaAdjustment(ACCEPTANCE);
    assert.equal(first.musicVolume, undefined);
    assert.equal(first.endCardSeconds, undefined);
    const current = { musicVolume: 0.34, endCardSeconds: 2 };
    const next = readReuseMediaAdjustment(FOLLOW_UP, current);
    assert.equal(next.musicVolume, 0.17);
    assert.equal(next.endCardSeconds, 3);
    const { plan } = buildReuseMediaTimeline({
      imageCount: 2,
      voiceUrl: "https://example.test/voice.mp3",
      musicUrl: "https://example.test/music.mp3",
      subtitleText: "HomeCheff",
      endCardText: "HomeCheff",
      musicVolume: next.musicVolume,
      endCardSeconds: next.endCardSeconds,
    });
    assert.equal(plan.musicVolume, 0.17);
    assert.equal(plan.dialogue.length, 1);
    assert.equal(plan.dialogue[0]?.url, "https://example.test/voice.mp3");
    assert.equal(plan.endCard.length, 1);
    assert.ok(plan.duckingEnvelopes.length > 0);
  });

  it("changes music volume and end-card duration independently", () => {
    const stored = {
      imageKeys: ["production/user-a/a.jpg"],
      voiceKey: "production/user-a/voice.mp3",
      musicKey: "production/user-a/music.mp3",
      subtitleText: "Hallo daar",
      endCardText: "HomeCheff",
      musicVolume: 0.2,
      endCardSeconds: 5,
    };
    const softer = applyReuseFieldChanges(stored, readReuseMediaAdjustment("Maak de muziek zachter", stored));
    assert.equal(softer.musicVolume, 0.1);
    assert.equal(softer.endCardSeconds, 5);
    assert.equal(softer.subtitleText, stored.subtitleText);
    assert.equal(softer.endCardText, stored.endCardText);
    assert.deepEqual(softer.imageKeys, stored.imageKeys);
    assert.equal(softer.voiceKey, stored.voiceKey);
    assert.equal(softer.musicKey, stored.musicKey);

    const longer = applyReuseFieldChanges(
      stored,
      readReuseMediaAdjustment("Houd de eindkaart één seconde langer", stored)
    );
    assert.equal(longer.musicVolume, 0.2);
    assert.equal(longer.endCardSeconds, 6);
    assert.equal(longer.subtitleText, stored.subtitleText);
    assert.equal(longer.voiceKey, stored.voiceKey);
    assert.equal(longer.musicKey, stored.musicKey);
    assert.equal(longer.endCardText, stored.endCardText);

    const both = applyReuseFieldChanges(
      stored,
      readReuseMediaAdjustment("Maak de muziek zachter. Houd de eindkaart 2 seconden langer.", stored)
    );
    assert.equal(both.musicVolume, 0.1);
    assert.equal(both.endCardSeconds, 7);

    const ducking = applyReuseFieldChanges(
      stored,
      readReuseMediaAdjustment("Zet de muziek zachter tijdens spraak", stored)
    );
    assert.equal(ducking.musicVolume, 0.2);
    assert.equal(ducking.endCardSeconds, 5);
    assert.equal(readReuseMediaAdjustment("make it softer").musicVolume, undefined);
    assert.equal(readReuseMediaAdjustment("make the music softer", stored).musicVolume, 0.1);
    assert.equal(
      readReuseMediaAdjustment("hold the end card one second longer", stored).endCardSeconds,
      6
    );
    assert.equal(readReuseMediaAdjustment("hold the end card one second longer", stored).musicVolume, undefined);
  });

  it("keeps a single follow-up wish on the free reuse plan", () => {
    const musicOnly = "Maak de muziek zachter";
    const cardOnly = "Houd de eindkaart één seconde langer";
    assert.equal(requestsExistingMediaOnly(musicOnly), false);
    assert.equal(isReuseFollowUp(musicOnly), true);
    assert.equal(isReuseFollowUp(cardOnly), true);
    assert.equal(isReuseFollowUp("Zet de muziek zachter tijdens spraak"), true);
    const musicPlan = buildStudioAiHomeIntentPlan({ prompt: musicOnly, activeReuseProject: true });
    assert.equal(musicPlan.reuseExistingMedia, true);
    assert.equal(musicPlan.free, true);
    assert.equal(musicPlan.billingActionType, null);
    const cardPlan = buildStudioAiHomeIntentPlan({ prompt: cardOnly, activeReuseProject: true });
    assert.equal(cardPlan.reuseExistingMedia, true);
    assert.equal(cardPlan.free, true);
    const untouched = buildStudioAiHomeIntentPlan({ prompt: musicOnly });
    assert.equal(untouched.reuseExistingMedia, false);
    const fresh = buildStudioAiHomeIntentPlan({
      prompt: "Genereer een nieuwe stem",
      activeReuseProject: true,
    });
    assert.equal(fresh.reuseExistingMedia, false);
  });

  it("uses supplied subtitle text and does not start transcription when text is missing", () => {
    assert.deepEqual(resolveReuseSubtitleText({ prompt: CUSTOMER, suppliedText: "Hallo daar" }), {
      text: "Hallo daar",
      source: "stored_text",
    });
    assert.equal(
      resolveReuseSubtitleText({ prompt: 'Voeg ondertiteling toe: "Verse soep van huis"' }).text,
      "Verse soep van huis"
    );
    assert.throws(
      () => resolveReuseSubtitleText({ prompt: CUSTOMER, suppliedText: "  " }),
      /SUBTITLES_NEED_TEXT/
    );
    assert.deepEqual(resolveReuseSubtitleText({ prompt: "Behoud de beelden en stem" }), {
      text: null,
      source: "none",
    });
    assert.equal(reuseRouteError("SUBTITLES_NEED_TEXT").code, "SUBTITLES_NEED_TEXT");
    assert.match(reuseRouteError("SUBTITLES_NEED_TEXT").error ?? "", /transcript/i);
  });

  it("rejects a storage key that is not owned by the account", () => {
    assert.equal(productionKeyOwnedBy("user-a", "production/user-a/file.jpg"), true);
    assert.equal(productionKeyOwnedBy("user-a", "production/user-b/file.jpg"), false);
    assert.equal(productionKeyOwnedBy("user-a", "production/user-a/../user-b/file.jpg"), false);
  });
});
