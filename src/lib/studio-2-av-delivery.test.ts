import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  avDurationsMatch,
  deliveryReady,
  planCustomerFinish,
  productPresentationSeconds,
  productWindowsFromShots,
  productionGoals,
  speechFitsTimeline,
  timelineDriftMs,
} from "./studio-2-av-delivery";

describe("studio av delivery", () => {
  it("rejects a matching file length as proof of sync when streams drift", () => {
    assert.equal(timelineDriftMs(76.167, 46.186), 29981);
    assert.equal(avDurationsMatch(46.208, 46.186), true);
    assert.equal(avDurationsMatch(76.167, 46.186), false);
  });

  it("counts only hero product windows and keeps speech inside the cut", () => {
    const windows = productWindowsFromShots([
      { start: 29.7, end: 30.5, productHero: true },
      { start: 32.2, end: 34.7, productHero: false },
      { start: 34.7, end: 36.2, productHero: true },
    ]);
    assert.equal(productPresentationSeconds(windows), 2.3);
    assert.equal(speechFitsTimeline([{ id: "no", speaker: "Sergio", start: 32.176, end: 34.656 }], 46.186), true);
  });

  it("holds a comedy-commercial product cut to shared delivery rules", () => {
    const ready = deliveryReady({
      videoSeconds: 46.186,
      audioSeconds: 46.186,
      spokenLines: [{ id: "close", speaker: "Sergio", start: 36.156, end: 44.716 }],
      productSeconds: 5.4,
      comedy: true,
      commercial: true,
    });
    assert.equal(ready.ok, true);
    const short = deliveryReady({
      videoSeconds: 46.186,
      audioSeconds: 46.186,
      spokenLines: [{ id: "close", speaker: "Sergio", start: 36.156, end: 44.716 }],
      productSeconds: 1.2,
      comedy: true,
      commercial: true,
    });
    assert.deepEqual(short.reasons, ["product-presentation-short"]);
  });

  it("combines product, comedy and commercial goals without a named episode route", () => {
    const goals = productionGoals({ wantsProducts: true, comedy: true, commercial: true });
    assert.equal(goals.productSeconds, 4);
    assert.equal(goals.needsReactions, true);
    assert.equal(goals.needsBrandClose, true);
  });

  it("plans customer finish from measured stems without a provider call", () => {
    const plan = planCustomerFinish({
      width: 1080,
      height: 1920,
      duration: 28,
      stems: [
        { id: "quiet", speakerId: "maker", lufs: -28.4, truePeakDb: -12.1, noiseFloorDb: -62 },
        { id: "loud", speakerId: "guest", lufs: -18.6, truePeakDb: -2.4, noiseFloorDb: -70 },
      ],
      speech: [
        { id: "quiet", speakerId: "maker", start: 1.2, end: 3.4 },
        { id: "loud", speakerId: "guest", start: 3.8, end: 5.1 },
      ],
      productPhotos: [{ start: 12, end: 16.2 }],
      reconstructedProductShots: [],
      productBox: { x: 180, y: 90, width: 720, height: 1280 },
      faceBoxes: [{ x: 240, y: 220, width: 600, height: 640 }],
      actionBoxes: [{ x: 300, y: 980, width: 480, height: 280 }],
      makerLines: ["Handgemaakt door de maker", "Ambacht"],
      comedySilence: [{ start: 11.4, end: 12.0 }],
      lipsync: [{ id: "quiet", deviationMs: 28, measured: true }],
      defects: [{ id: "quiet-maker", kind: "audio", localFix: true }],
      approvedReuse: ["counter.mp4", "product-original.jpg"],
    });
    assert.equal(plan.providerCalls, 0);
    assert.ok(plan.dialogue[0]!.gainDb > 6);
    assert.equal(plan.productSource, "original-photo");
  });
});
