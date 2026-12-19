import assert from "node:assert/strict";
import test from "node:test";
import { HOMECHEFF_BRAND, assessLogoSource, logoOutlineForContrast, planBrandClose } from "@/lib/studio-2-end-card";

const sentence = "Laat mijn logo en slogan verschijnen terwijl wij nog allemaal in beeld zijn.";

test("a brand close stays on the picture and keeps the faces clear", () => {
  const plan = planBrandClose(sentence, HOMECHEFF_BRAND, {
    frameWidth: 1080,
    frameHeight: 1620,
    protected: [
      { kind: "face", x: 40, y: 30, width: 1000, height: 430 },
      { kind: "subject", x: 40, y: 30, width: 1000, height: 1400 },
    ],
  });
  assert.ok(plan);
  assert.equal(plan.mode, "over-motion");
  assert.equal(plan.keepSubjects, true);
  assert.equal(plan.fullDarkPlate, false);
  assert.equal(plan.boundedPlate, false);
  assert.equal(plan.scrim, "soft-gradient");
  assert.equal(plan.passed, true);
  assert.ok(plan.readingHold >= 4);
  assert.ok(plan.duration >= plan.layers[3]!.start + plan.layers[3]!.fade + plan.readingHold - 0.01);
  assert.equal(plan.layers[3]?.text, "homecheff.eu");
  assert.equal(plan.layers[1]?.offer, "Vind of verkoop het bij jou in de buurt.");
  assert.ok(plan.box.y >= 30 + 430);
  assert.ok(plan.box.y + plan.box.height <= 1620 * 0.88 + 1);
  assert.deepEqual(plan.layers.map((layer) => layer.id), ["logo", "slogan", "categories", "website"]);
  assert.equal(plan.layers[1]?.aside, "(bijna)");
  assert.equal(plan.layers.every((layer) => layer.editable), true);
  assert.ok(plan.layers[1]!.start > plan.layers[0]!.start);
  assert.ok(plan.layers[3]!.start > plan.layers[2]!.start);
  assert.ok(plan.layers[3]!.start - plan.layers[2]!.start < 0.8);
  const withDance = planBrandClose(sentence, HOMECHEFF_BRAND, {
    frameWidth: 1080,
    frameHeight: 1620,
    movementSeconds: 3.25,
    protected: [{ kind: "face", x: 40, y: 20, width: 1000, height: 480 }],
  });
  assert.ok(withDance);
  assert.ok(Math.abs(withDance.layers[0]!.start - 3.25) < 0.02);
  assert.ok(withDance.layers[1]!.start > withDance.layers[0]!.start);
  assert.ok(withDance.duration >= withDance.layers[3]!.start + 4);
  const sky = planBrandClose(sentence, HOMECHEFF_BRAND, {
    frameWidth: 1080,
    frameHeight: 1620,
    protected: [
      { kind: "face", x: 70, y: 155, width: 240, height: 340 },
      { kind: "face", x: 430, y: 250, width: 240, height: 300 },
      { kind: "face", x: 800, y: 150, width: 250, height: 360 },
    ],
  });
  assert.ok(sky);
  assert.equal(sky.logoLockup.placement, "above-faces");
  assert.equal(sky.logoLockup.arrangement, "beside-name");
  assert.equal(sky.logoLockup.clearsFaces, true);
  assert.ok(sky.logoLockup.y >= 1620 * 0.08 - 1);
  assert.ok(sky.logoLockup.y + sky.logoLockup.height <= 250);
  assert.ok(sky.logoLockup.maxMarkHeight >= 80);
  assert.ok(sky.logoLockup.maxMarkHeight <= 120);
  assert.equal(logoOutlineForContrast(210, 30), "none");
  assert.equal(logoOutlineForContrast(28, 30), "white");
  const crushed = assessLogoSource({
    sourceWidth: 192,
    sourceHeight: 192,
    renderHeight: 168,
    removal: "every-light-pixel",
  });
  assert.equal(crushed.keepsLightParts, false);
  const source = assessLogoSource({
    sourceWidth: 1254,
    sourceHeight: 1254,
    renderHeight: sky.logoLockup.maxMarkHeight,
    removal: "edge-connected",
  });
  assert.equal(source.sharp, true);
  assert.equal(source.keepsLightParts, true);
});

test("a plain end card is a separate choice and a freeze is a still", () => {
  const plain = planBrandClose("Zet het logo op een effen achtergrond", HOMECHEFF_BRAND, {
    frameWidth: 1080,
    frameHeight: 1620,
  });
  assert.equal(plain?.mode, "solid");
  assert.equal(plain?.keepSubjects, false);
  const still = planBrandClose("Logo op een stilstaand eindbeeld", HOMECHEFF_BRAND, {
    frameWidth: 1080,
    frameHeight: 1620,
    protected: [{ kind: "face", x: 100, y: 40, width: 400, height: 300 }],
  });
  assert.equal(still?.mode, "over-still");
  assert.equal(planBrandClose("Alleen een wandeling door de tuin", HOMECHEFF_BRAND, {
    frameWidth: 1080,
    frameHeight: 1620,
  }), null);
});
