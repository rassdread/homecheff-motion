import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { christmasLogicAllowed, draftFromConversation, filledTemplateHref, hardcodedStoryFallbackPresent } from "./studio-chat-production-draft";
import { draftFromSimulatedConversation, estimateChatConversationCost, parseCreativeModelProposal, simulatedProposalFor } from "./studio-chat-creative";
import { studioPresetCards, presetClickNeverStartsPaidRender } from "./studio-preset-catalog";
import { contradictoryQcFlags, customerApprovalBlockedByQc, resolveInternalQcFlags } from "./studio-production-status";
import { evaluateVip26Eligibility, DEFAULT_VIP26_SERIES_RULES } from "./studio-vip26-series";
import { marketplaceSellerEligibleForSeries } from "./studio-vip26-marketplace";
import { qcCategoryVerdict, visualQcFromAnalysis } from "./studio-live-visual-qc";
import { plateQcFromObservation } from "./studio-live-plate-qc";

test("generic funny request does not invent a kapsalon story", () => {
  const draft = draftFromConversation(["Ik wil een grappige video."]);
  assert.equal(draft.scenes.length, 0);
  assert.equal(draft.business, null);
  assert.doesNotMatch(draft.summary, /kapsalon|klein beetje/);
  assert.equal(draft.estimatedUsd === 0.42, false);
  const source = readFileSync("src/lib/studio-chat-production-draft.ts", "utf8");
  assert.equal(source.includes("Doe maar een klein beetje eraf"), false);
  assert.equal(source.includes("estimatedUsd = 0.42"), false);
  assert.equal(hardcodedStoryFallbackPresent("Doe maar een klein beetje eraf"), true);
});

test("simulated industries get different proposals and follow-ups change stored scenes", () => {
  const cases = ["bakkerij", "kapsalon", "restaurant", "autogarage", "bloemist", "kinderfeestje", "verjaardag", "sportvereniging", "bruiloft", "productcommercial", "persoonlijke animatiefilm", "eigen bedrijfslocatie"];
  const summaries = new Set<string>();
  for (const item of cases) {
    const proposal = simulatedProposalFor(`Ik wil een video voor ${item}.`);
    assert.ok(proposal, item);
    summaries.add(proposal!.summary);
    const draft = draftFromSimulatedConversation([`Ik wil een video voor ${item}.`]);
    assert.ok(draft.scenes.length > 0, item);
    assert.equal(draft.paidStarted, false);
  }
  assert.equal(summaries.size, cases.length);
  const salon = draftFromSimulatedConversation(["Ik heb een kapsalon en wil een grappige video."]);
  const next = draftFromConversation(["Maak het einde grappiger en laat mijn medewerker de laatste zin zeggen."], salon);
  assert.equal(next.scenes.at(-1)?.speaker, "medewerker");
  assert.match(next.scenes.at(-1)?.action ?? "", /grappiger|droger/);
  assert.equal(filledTemplateHref(next).startsWith("/studio/app/templates/filled"), true);
  assert.equal(christmasLogicAllowed("Ik heb een kapsalon"), false);
});

test("model proposal parser keeps creative fields and rejects empty stories", () => {
  const parsed = parseCreativeModelProposal({
    summary: "Een bakkerijvideo over een te grote bestelling.",
    business: "bakkerij",
    scenes: [{ action: "Klant vraagt één broodje.", speaker: "Klant", line: "Eén broodje." }],
    proposals: [{ id: "b1", title: "Eén broodje", summary: "De bakker hoort een compliment." }],
    followUpQuestion: "Wie speelt de bakker?",
  });
  assert.equal(parsed?.business, "bakkerij");
  assert.equal(parsed?.scenes?.[0]?.speaker, "Klant");
  assert.equal(parseCreativeModelProposal({ summary: "" }), null);
});

test("chat cost estimate uses compact context prices", () => {
  const cost = estimateChatConversationCost({ turns: 8 });
  assert.ok(cost.perMessageUsd > 0);
  assert.ok(cost.usd50 > cost.usd10);
  assert.equal(cost.model.includes("sol") || cost.model.length > 0, true);
});

test("all 70 presets open a template and never start paid render", () => {
  const cards = studioPresetCards();
  assert.equal(cards.length, 70);
  for (const card of cards) {
    assert.equal(presetClickNeverStartsPaidRender(card), true);
    assert.equal(card.href.startsWith("/studio/"), true);
    assert.equal(card.startsPaidRender, false);
  }
});

test("unintended group composition fails storyboard QC", () => {
  const groupLeak = visualQcFromAnalysis({
    shotId: "ep3-oliebollen",
    expectedHumans: 1,
    ocr: [],
    detections: [
      { label: "person", confidence: 0.9, box: { x: 0.05, y: 0.2, width: 0.2, height: 0.7 } },
      { label: "person", confidence: 0.9, box: { x: 0.28, y: 0.2, width: 0.2, height: 0.7 } },
      { label: "person", confidence: 0.9, box: { x: 0.5, y: 0.2, width: 0.2, height: 0.7 } },
      { label: "person", confidence: 0.9, box: { x: 0.72, y: 0.2, width: 0.2, height: 0.7 } },
    ],
  });
  assert.equal(qcCategoryVerdict(groupLeak, "people"), "fail");
  assert.equal(qcCategoryVerdict(groupLeak, "composition"), "fail");
  const solo = visualQcFromAnalysis({
    shotId: "ep3-oliebollen",
    expectedHumans: 1,
    ocr: [],
    detections: [{ label: "person", confidence: 0.9, box: { x: 0.1, y: 0.2, width: 0.3, height: 0.7 } }],
  });
  assert.equal(qcCategoryVerdict(solo, "composition"), "pass");
  const plateLeak = plateQcFromObservation({
    shotId: "ep3-cheff",
    expectedHumans: 1,
    observation: {
      ocr: [],
      faces: [],
      hands: [],
      humans: [
        { x: 0.05, y: 0.2, width: 0.2, height: 0.7 },
        { x: 0.28, y: 0.2, width: 0.2, height: 0.7 },
        { x: 0.5, y: 0.2, width: 0.2, height: 0.7 },
        { x: 0.72, y: 0.2, width: 0.2, height: 0.7 },
      ],
    },
  });
  assert.equal(plateLeak.some((finding) => finding.id.endsWith("-composition") && finding.verdict === "fail"), true);
});

test("contradictory QC flags stay blocked and VIP26 stays inactive", () => {
  const repaired = resolveInternalQcFlags({ hasFail: false, needsHuman: true, mandatoryOpen: true });
  assert.equal(repaired.internalQcPassed, false);
  assert.equal(repaired.qcNeedsReview, true);
  assert.equal(contradictoryQcFlags(true, true), true);
  assert.equal(customerApprovalBlockedByQc({ internalQcPassed: true, qcNeedsReview: true }), true);
  assert.equal(DEFAULT_VIP26_SERIES_RULES.publicActivation, false);
  assert.equal(evaluateVip26Eligibility({
    activeVip26: true,
    businessProfileComplete: true,
    realOfferAvailable: true,
    referencesAvailable: true,
    permissionRecorded: true,
    homecheffApproved: false,
  }).eligible, false);
  assert.equal(marketplaceSellerEligibleForSeries({
    hasSellerProfile: true,
    subscriptionActive: true,
    publicActivation: false,
  }).eligible, false);
});
