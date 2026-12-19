import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CHEFF_VIDU_TEST_REQUEST,
  cinematicBudgetLines,
  firstViduTestQuote,
  estimatedCinematicRecurringUsd,
  knownRemainingProductionUsd,
  newMotionSeconds,
  q3Turbo1080Quote,
  spentViduTestUsd,
  viduLipsyncQuote,
} from "@/lib/comedy-cinematic-budget";
import { preparedImageEdits } from "@/lib/comedy-image-edit-plan";
import { RASTA_REPLY_LINE } from "@/lib/comedy-production-board";

describe("cinematic comedy budget", () => {
  it("prices the first Vidu test from the checked 1080p and lip-sync rates", () => {
    const test = firstViduTestQuote();
    assert.equal(CHEFF_VIDU_TEST_REQUEST.audio, false);
    assert.equal(CHEFF_VIDU_TEST_REQUEST.model, "viduq3-turbo");
    assert.equal(q3Turbo1080Quote(5).credits, 65);
    assert.equal(q3Turbo1080Quote(5).usd, 0.325);
    assert.equal(viduLipsyncQuote(5).credits, 20);
    assert.equal(viduLipsyncQuote(2.4).usd, 0.1);
    assert.equal(test.usd, 0.425);
    assert.equal(test.credits, 85);
  });

  it("keeps Broer and does not count the finished Vidu test twice", () => {
    assert.equal(RASTA_REPLY_LINE.startsWith("Broer"), true);
    assert.equal(spentViduTestUsd(), 0.425);
    assert.equal(newMotionSeconds(), 30);
    const remaining = knownRemainingProductionUsd();
    const withSpent = Math.round((remaining + spentViduTestUsd()) * 10000) / 10000;
    const everyPricedLine = Math.round(
      cinematicBudgetLines().reduce((sum, line) => sum + (line.usd ?? 0), 0) * 10000,
    ) / 10000;
    assert.equal(withSpent, everyPricedLine);
    assert.ok(remaining < everyPricedLine);
    assert.equal(estimatedCinematicRecurringUsd(), 1.175);
    const edits = preparedImageEdits();
    assert.equal(edits.every((edit) => edit.executable === false), true);
    const sentBack = edits[0].images.filter((image) => image.sends).map((image) => image.file);
    assert.deepEqual(sentBack, ["sergio-face-master.png", "sergio-wall-full.jpg", "sergio-coast-profile.jpg"]);
    assert.equal(edits[0].images.find((image) => image.file === "sergio-indoor-full.jpg")?.sends, false);
    assert.ok(edits[0].estimatedUsd > 0.25);
    assert.ok(edits[1].estimatedUsd > 0.25);
  });
});
