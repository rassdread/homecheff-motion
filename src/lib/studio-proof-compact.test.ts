import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { proofCompactTiming } from "@/lib/studio-proof-compact";

describe("dialogue proof compact timing", () => {
  it("keeps both voice recordings and only shortens the reaction", () => {
    const timing = proofCompactTiming();
    assert.equal(timing.rastaSeconds, 2.56);
    assert.equal(timing.cheffSeconds, 2.4);
    assert.equal(timing.pauseSeconds, 0.85);
    assert.equal(timing.durationSeconds, 5.81);
    assert.ok(timing.pauseSeconds >= 0.6 && timing.pauseSeconds <= 0.9);
    assert.ok(timing.punchFrom > timing.cheffAt);
    assert.ok(timing.punchTo < timing.durationSeconds);
  });
});
