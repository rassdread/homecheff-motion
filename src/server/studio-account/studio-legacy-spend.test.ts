import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { USD_PER_CREDIT } from "@/lib/studio-credit-constants";
import { legacyStudioBalanceCoversOriginalPrice } from "./studio-legacy-spend";

describe("legacy studio spend transition", () => {
  it("keeps a legacy-only balance spendable at the original credit cost", () => {
    assert.equal(legacyStudioBalanceCoversOriginalPrice(1000, 450), true);
    assert.equal(legacyStudioBalanceCoversOriginalPrice(0, 450), false);
    assert.equal(legacyStudioBalanceCoversOriginalPrice(10, 0), false);
  });

  it("does not treat one Studio credit as one HC", () => {
    assert.equal(USD_PER_CREDIT, 0.005);
    const publicHcStickerEur = 4.99 / 250;
    assert.ok(USD_PER_CREDIT < publicHcStickerEur);
  });

  it("does not debit HC when the legacy wallet covers the original price", () => {
    const legacyDebit = 450;
    const hcDebit = legacyStudioBalanceCoversOriginalPrice(1000, legacyDebit) ? 0 : 80;
    assert.equal(hcDebit, 0);
  });

  it("uses HC only when the legacy wallet cannot cover the original price", () => {
    assert.equal(legacyStudioBalanceCoversOriginalPrice(20, 450), false);
  });

  it("is idempotent for the same balance and price", () => {
    const first = legacyStudioBalanceCoversOriginalPrice(1000, 450);
    const second = legacyStudioBalanceCoversOriginalPrice(1000, 450);
    assert.equal(first, second);
  });
});
