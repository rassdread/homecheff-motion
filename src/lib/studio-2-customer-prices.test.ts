import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BRANDING_DISCOUNT_ACTIVATED, customerPriceOverview, quoteMotion1080p, quoteViduLipsync } from "./studio-2-customer-prices";

describe("technical customer prices", () => {
  it("prices 1080p motion and Vidu lipsync without making them free or activating branding discount", () => {
    const motion = quoteMotion1080p(5);
    const lipsync = quoteViduLipsync(5);
    assert.ok(motion.technicalHc > 0);
    assert.ok(lipsync.technicalHc > 0);
    assert.equal(motion.catalogHc, null);
    assert.equal(motion.freeBecauseUnpriced, false);
    assert.equal(lipsync.freeBecauseUnpriced, false);
    assert.equal(BRANDING_DISCOUNT_ACTIVATED, false);
    const overview = customerPriceOverview();
    assert.equal(overview.branding.activated, false);
    assert.equal(overview.branding.percent, 10);
    assert.ok(overview.motion1080p5s.technicalHc >= 1);
  });
});
