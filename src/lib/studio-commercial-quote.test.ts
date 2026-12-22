import assert from "node:assert/strict";
import test from "node:test";
import { customerQcStatus } from "./studio-qc-status";
import {
  commercialQuoteIsActive,
  productionInputForBusinessCard,
  quoteAllPresets,
  quoteProduction,
} from "./studio-commercial-quote";
import { reserveRepairHc, resolveRegenFreedom } from "./studio-regen-freedom";

test("proposed preset prices stay inactive unless the flag is on", () => {
  const previous = process.env.STUDIO_COMMERCIAL_QUOTE_V545;
  delete process.env.STUDIO_COMMERCIAL_QUOTE_V545;
  assert.equal(commercialQuoteIsActive(), false);
  if (previous === undefined) delete process.env.STUDIO_COMMERCIAL_QUOTE_V545;
  else process.env.STUDIO_COMMERCIAL_QUOTE_V545 = previous;
});

test("every preset receives one quote from the same function", () => {
  const rows = quoteAllPresets();
  assert.ok(rows.length >= 60);
  assert.equal(new Set(rows.map((row) => row.id)).size, rows.length);
  const montage = rows.find((row) => row.id === "business-product-ad");
  const motion = rows.find((row) => row.id === "goal_celebration");
  assert.ok(montage);
  assert.ok(motion);
  assert.ok(montage.realisticUsd < motion.realisticUsd);
  assert.equal(montage.animationSeconds, 0);
  assert.equal(montage.active, false);
  assert.equal(rows.every((row) => row.active === false), true);
});

test("image recovery is not added again to lipsync", () => {
  const spoken = quoteProduction({
    id: "sample",
    name: "Sample",
    category: "comedy",
    audience: "test",
    uploads: 1,
    generatedImages: 0,
    reusedImages: 0,
    scenes: 1,
    durationSeconds: 4,
    animationScenes: 0,
    lipsyncShots: 1,
    voiceCharacters: 0,
    music: "library",
    sfx: false,
  });
  const images = quoteProduction({
    id: "sample-image",
    name: "Sample image",
    category: "comedy",
    audience: "test",
    uploads: 1,
    generatedImages: 16,
    reusedImages: 0,
    scenes: 1,
    durationSeconds: 4,
    animationScenes: 0,
    lipsyncShots: 0,
    voiceCharacters: 0,
    music: "none",
    sfx: false,
  });
  assert.ok(spoken.realisticUsd - spoken.baseUsd < 0.05);
  assert.ok(images.realisticUsd > images.baseUsd * 1.5);
});

test("a photo montage and a changed brief use quoteProduction", () => {
  const card = quoteProduction(productionInputForBusinessCard("business-location", "Bedrijfslocatie"));
  const longer = quoteProduction({
    ...productionInputForBusinessCard("business-location", "Bedrijfslocatie"),
    scenes: 4,
    animationScenes: 4,
    lipsyncShots: 2,
    voiceCharacters: 120,
    music: "ai",
  });
  assert.ok(longer.realisticUsd > card.realisticUsd);
  assert.equal(longer.lipsyncShots, 2);
});

test("uncertain quality control does not reserve a paid repair", () => {
  const first = reserveRepairHc({
    settings: resolveRegenFreedom({ mode: "smart_repair" }),
    attemptsUsed: 0,
    projectAttemptsUsed: 0,
    maxProjectAttempts: 4,
    capturedHc: 0,
    reservedHc: 0,
    requestedHc: 12,
    confirmedMaxHc: 40,
    uncertain: true,
  });
  assert.equal(first.allowed, false);
  assert.equal(first.reason, "NEEDS_REVIEW");
  assert.equal(customerQcStatus("uncertain"), "NEEDS_REVIEW");
});

test("concurrent repair reservations cannot pass the confirmed maximum", () => {
  const settings = resolveRegenFreedom({ mode: "extended_qc" });
  const first = reserveRepairHc({
    settings,
    attemptsUsed: 0,
    projectAttemptsUsed: 0,
    maxProjectAttempts: 4,
    capturedHc: 0,
    reservedHc: 0,
    requestedHc: 30,
    confirmedMaxHc: 40,
    uncertain: false,
  });
  const second = reserveRepairHc({
    settings,
    attemptsUsed: 1,
    projectAttemptsUsed: 1,
    maxProjectAttempts: 4,
    capturedHc: 0,
    reservedHc: first.nextReservedHc,
    requestedHc: 30,
    confirmedMaxHc: 40,
    uncertain: false,
  });
  assert.equal(first.allowed, true);
  assert.equal(second.allowed, false);
  assert.ok(first.nextReservedHc <= 40);
});
