import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { homecheffDigitalWardrobe, identityLockHolds, identityOnlyPrompt, identityReferenceRouting, pickDistinctOutfits } from "./studio-digital-wardrobe";
import { episode3ChristmasVisitChoices, parseCustomerClothingInstruction } from "./studio-live-clothing";
import { planLiveShots } from "./studio-live-shot-plan";
import { episode3V9ClothingPrompt, episode3V9CostEstimate, episode3V9PromptGuard, episode3V9ReferenceInventory, episode3V9ShotList, EPISODE_3_V9_COMMERCIAL_VO } from "./studio-episode-3-v9-concept";
import { EPISODE_3_PROJECT_ID, episode3CustomerMustNotBeCopied, episode3DemyIdentityUseConfirmed, episode3ExternalProcessingAllowedForProduction, episode3ExternalProcessingBlocked, episode3PublicationStillClosed, episode3StreetViewStaysLocal, listAvailableEpisode3References, streetViewForbiddenInProviderPayload } from "./studio-episode-3-demy-references";
import { studioTestMediaPath } from "./studio-test-media-root";
import { fase59Allows, fase59ConservativePlan, FASE59_MAXIMUM_USD } from "./studio-fase59-budget";
import { flashbackKeepsOutfit, missingReferenceBlocksInvention, planFlashback, streetViewMayBeSentToExternalProvider, streetViewMayEnterCommercialVideo } from "./studio-live-flashback";
import { contradictoryQcFlags, customerApprovalBlockedByQc, mayAutoRelease, resolveInternalQcFlags } from "./studio-production-status";
import { applyFirstApproval, firstApprovalReady } from "./studio-live-approval";
import { identityDetectedIndependentlyOfSubtitle, qcCategoryVerdict, visualQcFromAnalysis } from "./studio-live-visual-qc";
import { planChatDirectorTurn, zetKlaarIsNotPaidPermission } from "./studio-chat-director";
import { studioPresetCards, presetClickNeverStartsPaidRender } from "./studio-preset-catalog";
import { DEFAULT_VIP26_SERIES_RULES, customerHcProtectedForVip26Production, evaluateVip26Eligibility, vip26SeriesPubliclyActive } from "./studio-vip26-series";
import { isolateCustomerReference, missingPermissionIsNotApproved, publicMarketingMediaDiffersFromPrivateProduction } from "./studio-reference-permissions";
import { cleanupJobTempDir, createJobTempDir, recoverAbandonedTempDirs, storagePreflight } from "./studio-job-temp-storage";
import { fase58EpisodeScenarios, noDoubleCount, unknownIsNotZero } from "./studio-fase58-cost";
import { nextLaunchPlatform, platformSwitchHref, unsafeCrossDomainTokenTransfer } from "./homecheff-unified-app";
import { paidLiveGenerationAllowed } from "./studio-live-paid-gate";
import { shouldSendReadyNotice } from "./studio-live-notifications";

test("permanent identity stays separate from winter clothing", () => {
  const wardrobe = homecheffDigitalWardrobe();
  const sergio = wardrobe.find((item) => item.identity.characterName === "Sergio")!;
  assert.equal(identityLockHolds(sergio.identity, { ...sergio.identity }), true);
  assert.match(identityOnlyPrompt(sergio.identity), /Do not copy clothing/);
  const routing = identityReferenceRouting({ needIdentity: true, needClothing: false, referenceContainsWorkwear: true });
  assert.equal(routing.copyClothingFromReference, false);
  const outfits = pickDistinctOutfits({ characterNames: ["Sergio", "Rasta", "DESIGNER", "CHEFF"], category: "winter" });
  assert.equal(new Set(outfits.map((item) => item.outfit.garments)).size, 4);
});

test("episode 3 visit clothing uses the definitive winter outfits without logos", () => {
  const choices = episode3ChristmasVisitChoices("Iedereen komt op kerstbezoek. Geen werkkleding en geen logo's.");
  assert.equal(choices.find((item) => item.characterName === "Sergio")?.outfitId, "sergio-winter-christmas");
  assert.equal(choices.find((item) => item.characterName === "Rasta")?.outfitId, "rasta-winter-christmas");
  assert.equal(choices.find((item) => item.characterName === "DESIGNER")?.outfitId, "designer-christmas-visit");
  assert.equal(choices.find((item) => item.characterName === "CHEFF")?.outfitId, "cheff-winter-christmas");
  assert.equal(choices.every((item) => item.branded === false), true);
  assert.equal(parseCustomerClothingInstruction("Geef mij deze keer een andere outfit.").otherOutfit, true);
  assert.equal(episode3ChristmasVisitChoices("Ik heb een oliebollenkraam. Geef mij deze keer een andere outfit.").every((item) => /half-zip|dark-green knitted|burgundy knitted|cream knitted/.test(item.garments)), true);
  const plan = planLiveShots({ messages: ["O DENNENBOOM"], title: "O DENNENBOOM" });
  const cheff = plan.shots.find((shot) => shot.id === "ep3-cheff")?.prompt ?? "";
  assert.match(cheff, /cream knitted winter sweater/);
  assert.doesNotMatch(cheff, /green apron with the name CHEFF/);
  assert.equal(episode3V9PromptGuard(cheff).staleWorkwear, false);
  assert.match(episode3V9ClothingPrompt(), /half-zip/);
});

test("v9 concept keeps v8 history and does not invent Demy", () => {
  const missingShots = episode3V9ShotList([]);
  assert.equal(missingShots.every((shot) => shot.renderedInV9 === false), true);
  assert.equal(missingShots.some((shot) => shot.status === "pending_references"), true);
  const missing = episode3V9ReferenceInventory([]);
  assert.equal(missing.inventedReplacement, false);
  assert.equal(missing.missing.length, 5);
  const root = studioTestMediaPath(".local-media", "references", EPISODE_3_PROJECT_ID);
  const available = listAvailableEpisode3References(root);
  assert.ok(available.length, "Original episode references not found; supply STUDIO_TEST_MEDIA_ROOT");
  assert.equal(available.includes("demy-face"), true);
  assert.equal(available.includes("praxis-location-overview"), true);
  assert.equal(available.includes("stall-20261029_164545"), true);
  assert.equal(available.includes("stall-20261029_164606"), true);
  const ready = episode3V9ReferenceInventory(available);
  assert.equal(ready.missing.length, 0);
  assert.equal(ready.customerCopied, false);
  assert.equal(ready.streetViewInVideo, false);
  assert.equal(episode3V9ShotList(available).some((shot) => shot.id === "ep3-flashback-demy" && shot.status === "ready_to_produce"), true);
  assert.equal(episode3V9ShotList(available).every((shot) => shot.renderedInV9 === false), true);
  assert.equal(episode3DemyIdentityUseConfirmed(), true);
  assert.equal(episode3ExternalProcessingAllowedForProduction(), true);
  assert.equal(episode3PublicationStillClosed(), true);
  assert.equal(episode3ExternalProcessingBlocked(), true);
  assert.equal(streetViewForbiddenInProviderPayload(["stall-20261029_164545", "demy-face"]), false);
  assert.equal(streetViewForbiddenInProviderPayload(["praxis-location-overview"]), true);
  assert.equal(episode3StreetViewStaysLocal(), true);
  assert.equal(episode3CustomerMustNotBeCopied(), true);
  assert.equal(streetViewMayEnterCommercialVideo(), false);
  assert.equal(streetViewMayBeSentToExternalProvider(false), false);
  const flashback = planFlashback({
    requested: true,
    presentLocationId: "living-room",
    flashbackLocationId: "praxis-vlaardingen-stall",
    characters: ["Sergio"],
    presentOutfitIds: { Sergio: "sergio-winter-christmas" },
    lockedObjects: [{ id: "paper-bag", shape: "full paper bag", color: "brown kraft", fill: "oliebollen", size: "full adult bag" }],
  });
  assert.equal(flashbackKeepsOutfit(flashback, "Sergio"), true);
  assert.equal(flashback.titleCard, "10 MINUTEN EERDER…");
  assert.match(EPISODE_3_V9_COMMERCIAL_VO, /Demy van Sweet & Salt/);
  assert.equal(episode3V9CostEstimate().paidStarted, false);
  assert.equal(missingReferenceBlocksInvention([], ["demy-face"]).inventedReplacement, false);
});

test("open QC never auto-releases and contradictory flags stay blocked", () => {
  const flags = resolveInternalQcFlags({ hasFail: false, needsHuman: true, mandatoryOpen: true });
  assert.equal(flags.internalQcPassed, false);
  assert.equal(flags.qcNeedsReview, true);
  assert.equal(contradictoryQcFlags(true, true), true);
  assert.equal(mayAutoRelease({ internalQcPassed: true, qcNeedsReview: true, status: "awaiting_first_approval" }), false);
  assert.equal(customerApprovalBlockedByQc({ internalQcPassed: true, qcNeedsReview: true }), true);
  assert.equal(firstApprovalReady({ status: "awaiting_first_approval", quoteHash: "q", internalQcPassed: false, qcNeedsReview: true }), true);
  assert.equal(applyFirstApproval({ status: "awaiting_first_approval", quoteHash: "q", internalQcPassed: false, qcNeedsReview: true }, 8).status, "animating");
  assert.equal(shouldSendReadyNotice({ kind: "preproduction_ready", internalQcPassed: true, incomplete: false, rejected: false, qcNeedsReview: true }), false);
});

test("identity failure is measured separately from subtitle text", () => {
  const findings = visualQcFromAnalysis({
    shotId: "blind-identity",
    expectedHumans: 1,
    ocr: ["O", "DENNENBOOM"],
    detections: [{ label: "person", confidence: 0.9, box: { x: 0.1, y: 0.2, width: 0.3, height: 0.6 } }],
    identityScore: 0.2,
    plateOcr: true,
  });
  assert.equal(qcCategoryVerdict(findings, "identity"), "fail");
  assert.equal(qcCategoryVerdict(findings, "baked-text"), "fail");
  assert.equal(identityDetectedIndependentlyOfSubtitle(findings), true);
  const subtitleOnly = visualQcFromAnalysis({
    shotId: "blind-sub",
    expectedHumans: 1,
    ocr: ["O", "DENNENBOOM"],
    detections: [{ label: "person", confidence: 0.9, box: { x: 0.1, y: 0.2, width: 0.3, height: 0.6 } }],
    identityScore: 0.9,
    plateOcr: true,
  });
  assert.equal(qcCategoryVerdict(subtitleOnly, "identity"), "pass");
  assert.equal(qcCategoryVerdict(subtitleOnly, "baked-text"), "fail");
});

test("chat director keeps zet klaar separate from paid production", () => {
  const idea = planChatDirectorTurn({ message: "Ik heb een oliebollenkraam en wil een grappige kerstvideo waarin ik zelf voorkom." });
  assert.equal(idea.paidGenerationAllowed, false);
  assert.ok(idea.followUpQuestion);
  const music = planChatDirectorTurn({ message: "Maak de muziek zachter." });
  assert.equal(music.changesPicture, false);
  assert.equal(music.changesVoice, false);
  const ready = planChatDirectorTurn({ message: "Akkoord, zet klaar." });
  assert.equal(ready.prepareTemplate, true);
  assert.equal(ready.paidGenerationAllowed, false);
  assert.equal(zetKlaarIsNotPaidPermission("Akkoord, zet klaar."), true);
});

test("presets open templates and never start a paid render", () => {
  const cards = studioPresetCards();
  assert.ok(cards.length > 10);
  assert.equal(cards.every((card) => presetClickNeverStartsPaidRender(card)), true);
  assert.equal(cards.some((card) => card.group === "business"), true);
});

test("VIP26 series stays inactive and protects customer HC", () => {
  assert.equal(vip26SeriesPubliclyActive(), false);
  assert.equal(DEFAULT_VIP26_SERIES_RULES.customerHcCharge, false);
  assert.equal(customerHcProtectedForVip26Production().reserved, 0);
  const eligibility = evaluateVip26Eligibility({
    activeVip26: true,
    businessProfileComplete: true,
    realOfferAvailable: true,
    referencesAvailable: true,
    permissionRecorded: false,
    homecheffApproved: false,
  });
  assert.equal(eligibility.eligible, false);
  assert.equal(eligibility.guaranteed, false);
});

test("missing reference permission is never treated as approved", () => {
  const permission = {
    id: "ref-1",
    ownerId: "owner-a",
    kind: "face" as const,
    source: "upload",
    allowedUse: ["episode"],
    allowedProjectIds: ["p1"],
    externalProcessing: null,
    publication: null,
    commercialPromotion: null,
    revoked: false,
  };
  assert.equal(missingPermissionIsNotApproved(permission), true);
  assert.equal(isolateCustomerReference(permission, "owner-b"), false);
  assert.equal(publicMarketingMediaDiffersFromPrivateProduction("production"), "private_required");
});

test("temporary job storage cleans only after durable results and recovers abandoned dirs", async () => {
  const dir = await createJobTempDir("fase58-test");
  await writeFile(path.join(dir, "scratch.txt"), "tmp");
  const blocked = await cleanupJobTempDir({ dir, durableResultsSaved: false, durableResultsChecked: false });
  assert.equal(blocked.removed, false);
  const cleaned = await cleanupJobTempDir({ dir, durableResultsSaved: true, durableResultsChecked: true });
  assert.equal(cleaned.removed, true);
  const isolated = await mkdtemp(path.join(tmpdir(), "hc-fase58-root-"));
  const abandoned = await mkdtemp(path.join(isolated, "hc-live-"));
  const recovered = await recoverAbandonedTempDirs({ activeJobDirs: [], maxAgeMs: 0, now: Date.now() + 10, root: isolated });
  assert.equal(recovered.removed.includes(abandoned), true);
  assert.equal(storagePreflight({ freeBytes: 3_000_000_000, neededBytes: 100, minFreeBytes: 2_000_000_000 }).ok, true);
});

test("unknown costs stay unknown and prices stay inactive", () => {
  assert.equal(unknownIsNotZero({ id: "chat", usd: null, certainty: "unknown" }), true);
  const model = fase58EpisodeScenarios({
    firstEpisodeUsd: 4.05,
    sequelUsd: 4.05,
    outfitChangeUsd: 0.7,
    newEntrepreneurUsd: 0.8,
    newLocationUsd: 0.9,
    reusedCommercialUsd: 3.2,
    vip26Usd: 4.8,
    normalCustomerUsd: 4.05,
  });
  assert.equal(model.pricesActivated, false);
  assert.equal(model.volumes.some((row) => row.count === 100), true);
  assert.equal(noDoubleCount({ recurringUsd: 4, researchUsd: 0.2, reserveUsd: 1.2, actualRepairUsd: 0.4 }), 4.6);
});

test("unified app remembers the last platform without moving tokens", () => {
  assert.equal(nextLaunchPlatform({ lastPlatform: null, alwaysStartLast: true, firstOpen: true }), "chooser");
  assert.equal(nextLaunchPlatform({ lastPlatform: "studio", alwaysStartLast: true, firstOpen: false }), "studio");
  assert.equal(unsafeCrossDomainTokenTransfer(), false);
  assert.equal(platformSwitchHref("studio", { local: true }), "/studio/app");
  assert.match(platformSwitchHref("studio"), /studio\.homecheff\.eu/);
  assert.equal(paidLiveGenerationAllowed("motion"), false);
  assert.equal(paidLiveGenerationAllowed("lipsync"), false);
});

test("fase 5.9 budget stays at two dollars and blocks overflow", () => {
  const plan = fase59ConservativePlan();
  assert.equal(FASE59_MAXIMUM_USD, 2);
  assert.equal(plan.motionIncluded, false);
  assert.equal(plan.lipsyncIncluded, false);
  assert.equal(plan.plannedUsd <= FASE59_MAXIMUM_USD, true);
  assert.equal(plan.repairReserveUsd >= 0, true);
  assert.equal(fase59Allows([], 0.12).allowed, true);
  assert.equal(fase59Allows([{ purpose: "plate", estimatedUsd: 1.90, measuredUsd: 1.90, actualUsd: null }], 0.12).allowed, false);
});
