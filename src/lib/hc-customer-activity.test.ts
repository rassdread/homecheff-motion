import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mapGrowthCustomerActivity } from "@/lib/hc-customer-activity";

describe("central HC customer activity", () => {
  it("keeps customer fields and drops incomplete rows", () => {
    const rows = mapGrowthCustomerActivity([
      {
        id: "a",
        createdAt: "2026-12-15T10:00:00.000Z",
        labelNl: "Studio video",
        deltaHc: -12,
        direction: "debit",
        product: "STUDIO",
        operation: "motion",
      },
      { id: "skip", deltaHc: 0, direction: "credit", labelNl: "leeg", createdAt: "2026-12-15T10:00:00.000Z" },
      null,
    ]);
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0], {
      id: "a",
      createdAt: "2026-12-15T10:00:00.000Z",
      description: "Studio video",
      deltaHc: -12,
      direction: "debit",
      product: "STUDIO",
    });
  });
});
