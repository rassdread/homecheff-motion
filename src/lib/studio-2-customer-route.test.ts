import assert from "node:assert/strict";
import test from "node:test";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import { auditProductionRules, productionKnowledgeCounts } from "@/lib/studio-2-production-knowledge";
import { proposeCustomerRevision, repairRoundDecision } from "@/lib/studio-2-customer-revision";
import { followUpDiscount, highestDiscountForContribution, quoteStudioPromo, removeCreditLater } from "@/lib/studio-2-promo-discount";
import { deliveryQcReport } from "@/lib/studio-2-delivery-qc";
import { COMEDY_LEDGER, comedyCostScenarios, discountTable, providerUsdToCentralHc, recommendFromProviderUsd, responsibleDiscounts } from "@/lib/studio-2-production-cost";
import { groupVideoFeed, restoreAsNewVersion, type FeedVersion } from "@/lib/studio-2-video-feed";
import { planBrandClose, HOMECHEFF_BRAND } from "@/lib/studio-2-end-card";

const NOTES = [
  "Mijn broek verandert halverwege.",
  "Mijn glimlach is overdreven.",
  "Ik wil zelfverzekerder overkomen.",
  "De mond beweegt niet bij het spreken.",
  "Ik hoor deze zin bijna niet.",
  "Het logo is onscherp.",
  "De mand wordt afgesneden.",
  "Hij loopt terwijl ik om dansen vroeg.",
  "De dans past niet bij de muziek.",
  "Maak de muziek wat zwoeler.",
  "Laat het dansje iets langer doorgaan.",
  "Laat de eindtekst over het laatste beeld verschijnen.",
  "Verander alleen de laatste scène.",
  "Gebruik dezelfde personages voor een nieuwe video.",
  "Laat mijn kleding voortaan hetzelfde blijven.",
];

test("ordinary notes become one proposal and do not charge", () => {
  for (const note of NOTES) {
    const proposal = proposeCustomerRevision(note);
    assert.equal(proposal.actions.length, 1);
    assert.notEqual(proposal.actions[0]?.bearer, "undecided");
    assert.equal(proposal.hcReserved, 0);
    assert.equal(proposal.hcConsumed, 0);
    assert.equal(proposal.providerCalls, 0);
    assert.equal(proposal.commercialTermsActive, false);
  }
  const mixed = proposeCustomerRevision("Mijn broek verandert, de muziek is te hard en het logo moet groter.");
  assert.equal(mixed.actions.length, 3);
  assert.equal(mixed.actions[0]?.category, "brief_deviation");
  assert.equal(mixed.actions[1]?.local, true);
  assert.equal(mixed.actions[2]?.category, "local_edit");
  assert.equal(repairRoundDecision({ deviations: 3, roundsAlreadyUsed: 0 }).included, true);
  assert.equal(repairRoundDecision({ deviations: 1, roundsAlreadyUsed: 1 }).included, false);
});

test("the promo discount is quoted and not activated", () => {
  const quote = quoteStudioPromo({ originalHc: 1000, percent: 10, providerHc: 400 });
  assert.equal(quote.activated, false);
  assert.equal(quote.discountHc, 100);
  assert.equal(quote.finalHc, 900);
  assert.equal(removeCreditLater({ discountHcEnjoyed: 100 }).chargeHc, 100);
  assert.equal(followUpDiscount({ alreadyDiscounted: true, percent: 10 }), 0);
  assert.equal(highestDiscountForContribution({ listMultiple: 2.5, minimumContribution: 0.5 }), 20);
  assert.equal(responsibleDiscounts().at40, 30);
  const table = discountTable(COMEDY_LEDGER.keptUsd);
  assert.equal(table.length, 9);
  assert.ok(table[0].contribution > table[8].contribution);
});

test("versions group without overwriting an approved export", () => {
  const older: FeedVersion = {
    id: "f17",
    projectId: "tuin",
    projectName: "Alles uit eigen tuin",
    version: "4F.17",
    createdAt: "2026-12-17T16:00:00.000Z",
    status: "goedgekeurd",
    mediaUrl: "/api/studio/acceptance-media/f17-film.mp4",
    hcUsed: 0,
  };
  const newer: FeedVersion = { ...older, id: "f18", version: "4F.18", createdAt: "2026-12-17T17:00:00.000Z", status: "met studiovermelding", mediaUrl: "/api/studio/acceptance-media/f18-film.mp4" };
  const feed = groupVideoFeed([older, newer]);
  assert.equal(feed[0]?.latest.id, "f18");
  assert.equal(feed[0]?.earlier[0]?.id, "f17");
  const restored = restoreAsNewVersion(older, "2026-12-17T18:00:00.000Z");
  assert.notEqual(restored.id, older.id);
  assert.equal(older.mediaUrl, "/api/studio/acceptance-media/f17-film.mp4");
  assert.equal(restored.mediaUrl, older.mediaUrl);
});

test("quality control does not invent a guarantee", () => {
  const report = deliveryQcReport();
  assert.equal(report.guarantee, false);
  assert.equal(report.providerStatusIsProof, false);
  assert.ok(report.items.some((item) => item.level === "not_available"));
  assert.ok(report.items.some((item) => item.level === "checked"));
});

test("the recorded comedy cost is not treated as a new price", () => {
  assert.equal(COMEDY_LEDGER.chargedUsd, 9.8933);
  assert.equal(round4(COMEDY_LEDGER.keptUsd + COMEDY_LEDGER.unusedUsd), 9.8933);
  const advice = recommendFromProviderUsd(COMEDY_LEDGER.keptUsd);
  assert.equal(advice.priceChanged, false);
  assert.ok(advice.hc > 0);
  const central = providerUsdToCentralHc(COMEDY_LEDGER.keptUsd);
  assert.ok(central.hc > 800 && central.hc < 950);
  assert.notEqual(central.hc, advice.hc);
  assert.equal(comedyCostScenarios().find((row) => row.id === "text_and_music")?.providerUsd, 0);
  const promo = readCustomerIntent("Maak een grappige promotievideo voor mijn bedrijf met mijn eigen personages en mijn eigen stem.");
  assert.equal(promo.workflow, "new_video");
  assert.equal(promo.parts.includes("funny"), true);
  assert.equal(promo.parts.includes("voice"), true);
  const rules = auditProductionRules(promo);
  assert.equal(productionKnowledgeCounts().found, rules.length);
  assert.equal(rules.filter((rule) => rule.execution).length, 0);
  const close = planBrandClose("Laat mijn logo en slogan verschijnen terwijl wij nog allemaal in beeld zijn.", HOMECHEFF_BRAND, {
    frameWidth: 1080,
    frameHeight: 1620,
  });
  assert.equal(close?.providerCalls, undefined);
  assert.equal(close?.keepSubjects, true);
});

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}
