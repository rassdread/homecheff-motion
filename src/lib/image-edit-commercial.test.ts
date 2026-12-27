import assert from "node:assert/strict";
import test from "node:test";
import { decideImageCommercial, hcForContribution, netEurPerHc } from "@/lib/image-edit-commercial";

test("a source image is a pending edit and does not receive the 12 HC generation price", () => {
  const edit = decideImageCommercial({ hasSourceImage: true });
  assert.equal(edit.technicalOperation, "images.edits");
  assert.equal(edit.quotedAction, "image_edit");
  assert.equal(edit.quotedHc, null);
  assert.equal(edit.executable, false);
  assert.equal(edit.mapping, "pending");
  assert.equal(edit.reservationAction, "image_edit");
  const fresh = decideImageCommercial({ hasSourceImage: false });
  assert.equal(fresh.mapping, "aligned");
  assert.equal(fresh.quotedHc, 12);
  assert.equal(fresh.technicalOperation, "images.generations");
});

test("intro pricing quotes a customer image edit at the central 14 HC rate", () => {
  const previous = process.env.STUDIO_INTRO_PRICING_V567C;
  process.env.STUDIO_INTRO_PRICING_V567C = "on";
  try {
    const edit = decideImageCommercial({ hasSourceImage: true });
    assert.equal(edit.quotedHc, 14);
    assert.equal(edit.executable, true);
    assert.equal(edit.mapping, "aligned");
    assert.equal(edit.reservationAction, "image_edit");
  } finally {
    if (previous == null) delete process.env.STUDIO_INTRO_PRICING_V567C;
    else process.env.STUDIO_INTRO_PRICING_V567C = previous;
  }
});

test("twelve HC does not fund a published high portrait output at a 50 percent contribution", () => {
  const net = netEurPerHc({
    packEur: 4.99,
    packHc: 250,
    vatRate: 0.21,
    cardPercent: 0.029,
    cardFixedEur: 0.25,
  });
  const hc = hcForContribution({
    providerUsd: 0.165,
    usdToEur: 0.92,
    netEurPerHc: net,
    contributionMargin: 0.5,
  });
  assert.equal(net > 0.01 && net < 0.02, true);
  assert.equal(hc > 12, true);
});
