import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildStudioAiHomeIntentPlan } from "@/lib/studio-ai-home-intent";
import {
  buildReuseMediaTimeline,
  productionKeyOwnedBy,
  readReuseMediaAdjustment,
  requestsExistingMediaOnly,
  reuseRequestsSubtitles,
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
    assert.equal(ducked.musicVolume, 0.34);
    assert.equal(ducked.endCardSeconds, 2);
  });

  it("ducks on the first pass and lowers the bed only on the follow-up", () => {
    const first = readReuseMediaAdjustment(ACCEPTANCE);
    assert.equal(first.musicVolume, 0.34);
    assert.equal(first.endCardSeconds, 2);
    const next = readReuseMediaAdjustment(FOLLOW_UP, first);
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

  it("rejects a storage key that is not owned by the account", () => {
    assert.equal(productionKeyOwnedBy("user-a", "production/user-a/file.jpg"), true);
    assert.equal(productionKeyOwnedBy("user-a", "production/user-b/file.jpg"), false);
    assert.equal(productionKeyOwnedBy("user-a", "production/user-a/../user-b/file.jpg"), false);
  });
});
