import assert from "node:assert/strict";
import test from "node:test";
import { decideImageCommercial, hcForContribution, netEurPerHc } from "@/lib/image-edit-commercial";

test("a source image is an edit while the live quote still says image generation", () => {
  const edit = decideImageCommercial({ hasSourceImage: true });
  assert.equal(edit.technicalOperation, "images.edits");
  assert.equal(edit.quotedAction, "image_generation");
  assert.equal(edit.quotedHc, 12);
  assert.equal(edit.executable, false);
  assert.equal(edit.mapping, "misclassified");
  const fresh = decideImageCommercial({ hasSourceImage: false });
  assert.equal(fresh.mapping, "aligned");
  assert.equal(fresh.technicalOperation, "images.generations");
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
