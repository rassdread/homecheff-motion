import assert from "node:assert/strict";
import test from "node:test";
import { STUDIO_NL_HC_ACTION_TARGETS } from "./studio-nl-b2c-catalog";
import {
  introPricingIsActive,
  liveActionCatalogUnchanged,
  STUDIO_INTRO_HC_CATALOG,
  STUDIO_INTRO_PRESET_HC,
  STUDIO_PROPOSED_INTRO_HC,
  talkingAvatarBundleHc,
} from "./studio-intro-pricing-catalog";
import { customerFacingHcTotal, nominalHcFaceEur, quoteIntroProduction } from "./studio-intro-production-quote";
import { quoteMotion1080p } from "./studio-2-customer-prices";
import {
  allocateIntroHcBackedPlatformRevenue,
  contributionMargin,
  customerPackEur,
  hcFaceValueEur,
  correctedAnnualAffiliateHcGrant,
  legacyBrokenAnnualAffiliateHcGrant,
  INTRO_PLANS,
  splitMainPartnerAffiliate,
} from "./studio-intro-pricing-economics";

test("live catalog stays unchanged while intro pricing is inactive", () => {
  assert.equal(introPricingIsActive({}), false);
  assert.equal(introPricingIsActive({ NEXT_PUBLIC_STUDIO_INTRO_PRICING_V567C: "on" }), true);
  assert.equal(liveActionCatalogUnchanged(), true);
  assert.equal(STUDIO_NL_HC_ACTION_TARGETS.image_generation, 12);
  assert.equal(STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo, 80);
  assert.equal(quoteMotion1080p(5).catalogHc, 82);
  assert.equal(quoteMotion1080p(8).catalogHc, 99);
});

test("proposed intro rates stay recorded separately from the annual-safe catalog", () => {
  assert.equal(STUDIO_PROPOSED_INTRO_HC.image_generation, 8);
  assert.equal(STUDIO_PROPOSED_INTRO_HC.motion_render_5s_720p_turbo, 60);
  assert.equal(STUDIO_PROPOSED_INTRO_HC.motion_render_5s_1080p_turbo, 62);
  assert.equal(STUDIO_PROPOSED_INTRO_HC.lipsync_5s, 20);
  assert.equal(STUDIO_PROPOSED_INTRO_HC.lipsync_talking_avatar, 100);
  assert.equal(STUDIO_INTRO_HC_CATALOG.motion_render_5s_720p_turbo, 55);
  assert.equal(STUDIO_INTRO_HC_CATALOG.motion_render_5s_1080p_turbo, 62);
  assert.equal(STUDIO_INTRO_HC_CATALOG.motion_render_8s_1080p_turbo, 79);
  assert.equal(STUDIO_INTRO_HC_CATALOG.lipsync_talking_avatar, 118);
  assert.equal(STUDIO_INTRO_HC_CATALOG.storyboard_generation, 4);
  assert.equal(STUDIO_INTRO_HC_CATALOG.image_edit, 14);
  assert.equal(STUDIO_INTRO_HC_CATALOG.publish_mp4_export, 0);
  assert.equal(STUDIO_INTRO_HC_CATALOG.montage_local, 0);
  assert.equal(STUDIO_INTRO_HC_CATALOG.ai_analysis, 8);
  assert.equal(STUDIO_INTRO_HC_CATALOG.fusion_render, 8);
  assert.equal(STUDIO_INTRO_HC_CATALOG.studio_orchestrator_production, 0);
  assert.equal(STUDIO_INTRO_HC_CATALOG.subtitle_transcription, 4);
  assert.equal(STUDIO_INTRO_HC_CATALOG.translation_export, 9);
  assert.equal(STUDIO_INTRO_HC_CATALOG.transformation_session, 6);
  assert.equal(STUDIO_INTRO_HC_CATALOG.assistant_interpret, 0);
  assert.equal(STUDIO_INTRO_HC_CATALOG.ocr_scan, 3);
  assert.equal(talkingAvatarBundleHc(), 98);
});

test("all 70 presets have one bundle price and guest stays unpriced", () => {
  const ids = Object.keys(STUDIO_INTRO_PRESET_HC);
  assert.equal(ids.length, 70);
  assert.equal(STUDIO_INTRO_PRESET_HC.goalkeeper_save, 261);
  assert.equal(STUDIO_INTRO_PRESET_HC.street_interview, 287);
  assert.equal(STUDIO_INTRO_PRESET_HC["business-product-ad"], 21);
  assert.equal(STUDIO_INTRO_PRESET_HC["business-series-guest"], 0);
});

test("preset quote does not add bundled image motion or lipsync again", () => {
  const quote = quoteIntroProduction({
    presetId: "street_interview",
    images: 5,
    motionBlocks5s1080: 5,
    lipsyncBlocks5s: 2,
    voices: 1,
    montage: true,
  });
  assert.equal(quote.presetApplied, true);
  assert.equal(quote.bundledActionsExcluded, true);
  assert.equal(quote.totalHc, 287);
  assert.equal(quote.lines.some((line) => line.action === "image_generation"), false);
  assert.equal(quote.lines.some((line) => line.action === "motion_render_5s_1080p_turbo"), false);
  assert.equal(customerFacingHcTotal(quote), "287 HC");
  assert.equal(quote.reservedHc, 0);
  assert.equal(quote.consumedHc, 0);
});

test("custom production charges only new work and reuse is free", () => {
  const quote = quoteIntroProduction({
    images: 3,
    reusedImages: 2,
    motionBlocks5s1080: 4,
    reusedMotionBlocks: 3,
    lipsyncBlocks5s: 2,
    reusedLipsyncBlocks: 2,
    voices: 1,
    reusedVoices: 1,
    montage: true,
    languageVersion: true,
  });
  assert.equal(quote.totalHc, 8 + 62);
  assert.equal(quote.lines.find((line) => line.action === "image_reuse")?.hc, 0);
  assert.equal(quote.lines.find((line) => line.action === "lipsync_reuse")?.hc, 0);
});

test("repair is charged separately and talking avatar is one bundle", () => {
  const repair = quoteIntroProduction({
    reusedImages: 1,
    reusedMotionBlocks: 1,
    repairs: { motionBlocks5s1080: 1 },
  });
  assert.equal(repair.totalHc, 62);
  const avatar = quoteIntroProduction({ talkingAvatar: true, images: 1, voices: 1, motionBlocks5s1080: 1, lipsyncBlocks5s: 1 });
  assert.equal(avatar.totalHc, 118);
  assert.equal(avatar.lines.filter((line) => line.action === "lipsync_talking_avatar").length, 1);
  assert.equal(avatar.lines.some((line) => line.action === "lipsync_5s"), false);
});

test("efficient O Dennenboom customer flow charges unique approved shots only", () => {
  const quote = quoteIntroProduction({
    images: 14,
    motionBlocks5s1080: 16,
    lipsyncBlocks5s: 7,
    voices: 4,
    montage: true,
  });
  assert.equal(quote.totalHc, 14 * 8 + 16 * 62 + 7 * 20 + 4 * 8);
  assert.equal(quote.totalHc, 1276);
  const followUp = quoteIntroProduction({
    images: 14,
    reusedImages: 14,
    motionBlocks5s1080: 16,
    reusedMotionBlocks: 16,
    lipsyncBlocks5s: 7,
    reusedLipsyncBlocks: 7,
    voices: 4,
    reusedVoices: 4,
    montage: true,
    languageVersion: true,
  });
  assert.equal(followUp.totalHc, 0);
  assert.equal(nominalHcFaceEur(quote.totalHc), 12.76);
  assert.equal(customerPackEur(quote.totalHc), 25.51);
});

test("central HC face stays €0.01 and sale price splits into face plus platform fee", () => {
  assert.equal(hcFaceValueEur(100), 1);
  const pack = allocateIntroHcBackedPlatformRevenue({ grossPriceEur: 19.99, hcGranted: 1000 });
  assert.equal(pack.hcFaceValueEur, 10);
  assert.equal(pack.platformFeeGrossEur, 9.99);
  assert.equal(pack.eligiblePlatformRevenueEur, 6.49);
  assert.equal(pack.affiliate50PercentShareEur, 3.25);
  const creator = allocateIntroHcBackedPlatformRevenue({ grossPriceEur: 15, hcGranted: 900 });
  assert.equal(creator.hcFaceValueEur, 9);
  assert.equal(creator.platformFeeGrossEur, 6);
  assert.equal(creator.affiliate50PercentShareEur, 1.7);
  const studio = allocateIntroHcBackedPlatformRevenue({ grossPriceEur: 79, hcGranted: 5000 });
  assert.equal(studio.hcFaceValueEur, 50);
  assert.equal(studio.platformFeeGrossEur, 29);
  assert.equal(studio.affiliate50PercentShareEur, 8.22);
  const split = splitMainPartnerAffiliate(studio.eligiblePlatformRevenueEur, true);
  assert.equal(split.partnerEur, 6.57);
  assert.equal(split.mainEur, 1.64);
  assert.equal(split.poolEur, 8.22);
});

test("annual affiliate uses yearly cash and twelve monthly HC grants", () => {
  assert.equal(legacyBrokenAnnualAffiliateHcGrant(INTRO_PLANS.studio.monthlyHc), 5000);
  assert.equal(correctedAnnualAffiliateHcGrant(INTRO_PLANS.studio.monthlyHc), 60000);
  const corrected = allocateIntroHcBackedPlatformRevenue({
    grossPriceEur: INTRO_PLANS.studio.yearlyEur,
    hcGranted: correctedAnnualAffiliateHcGrant(INTRO_PLANS.studio.monthlyHc),
  });
  assert.equal(corrected.hcFaceValueEur, 600);
  assert.equal(corrected.stripeFeeEur, 11.31);
  assert.equal(corrected.affiliate50PercentShareEur, 35.79);
  const broken = allocateIntroHcBackedPlatformRevenue({
    grossPriceEur: INTRO_PLANS.studio.yearlyEur,
    hcGranted: legacyBrokenAnnualAffiliateHcGrant(INTRO_PLANS.studio.monthlyHc),
  });
  assert.equal(broken.affiliate50PercentShareEur, 297.04);
});

test("30 percent contribution holds without affiliate and is reported separately with affiliate", () => {
  const studio = INTRO_PLANS.studio;
  const month = contributionMargin({
    grossEur: studio.monthlyEur,
    months: 1,
    hcGrant: studio.monthlyHc,
    discount: studio.discount,
    hcPerClip: 82,
    cogsUsd: 0.325,
    storageGb: studio.storageGb,
  });
  const year = contributionMargin({
    grossEur: studio.yearlyEur,
    months: 12,
    hcGrant: studio.monthlyHc * 12,
    discount: studio.discount,
    hcPerClip: 82,
    cogsUsd: 0.325,
    storageGb: studio.storageGb,
  });
  assert.ok(month.marginPercent >= 30);
  assert.ok(year.marginPercent >= 30);
  const monthAff = contributionMargin({
    grossEur: studio.monthlyEur,
    months: 1,
    hcGrant: studio.monthlyHc,
    discount: studio.discount,
    hcPerClip: 82,
    cogsUsd: 0.325,
    storageGb: studio.storageGb,
    affiliateEur: 8.22,
  });
  assert.ok(monthAff.marginPercent < 30);
  const proposedYear = contributionMargin({
    grossEur: studio.yearlyEur,
    months: 12,
    hcGrant: studio.monthlyHc * 12,
    discount: studio.discount,
    hcPerClip: 62,
    cogsUsd: 0.325,
    storageGb: studio.storageGb,
  });
  assert.ok(proposedYear.marginPercent < 30);
  assert.equal(liveActionCatalogUnchanged(), true);
  assert.equal(introPricingIsActive({}), false);
});

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
