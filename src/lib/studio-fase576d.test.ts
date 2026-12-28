import assert from "node:assert/strict";
import test from "node:test";
import { readCustomerIntent } from "./studio-2-customer-intent";
import { buildCustomerProposal } from "./studio-2-customer-proposal";
import { liveProductionGate } from "./studio-live-production-gate";
import { customerLlmAllowedFor } from "./studio-2-customer-ai";
import {
  ISOLATED_CERT_CHAT_PLAN,
  ISOLATED_CERT_EMAIL,
  isolatedCertificationAllowed,
  isolatedCertificationChatCeilings,
  isolatedCertificationPaidAllowed,
} from "./studio-fase576d-isolated-certification";
import {
  affiliateCharacterProposals,
  affiliateFilmBudgetA,
  affiliateFilmBudgetB,
  isAffiliateFilmBrief,
} from "./studio-affiliate-film-budget";
import { STUDIO_COMMERCIAL_OWNER_APPROVAL } from "./studio-commercial-owner-approval";
import { isNewStudioYearlyCheckoutEnabled } from "./studio-subscription-checkout-guard";

const FILM_BRIEF = "Maak een nieuwe productieversie van de bestaande affiliatefilm. CHEFF, DESIGNER en RASTA beginnen als originele mascottes, lopen samen naar een mysterieuze transformatieplek, verdwijnen volledig in rook en licht, en komen daarna tegelijk terug als fotorealistische mensen. Geen portaal. Daarna legt Eva het affiliateprogramma uit. Ongeveer 20-25 seconden, 9:16, 1080p. Hergebruik bestaande personages, stemmen en beelden. Start nog geen productie. Toon eerst het voorstel en de volledige HC-kosten.";

const certEnv = {
  OPENAI_API_KEY: "sk-test",
  STUDIO_ISOLATED_CERT_576D: "1",
  STUDIO_ISOLATED_CERT_576D_EXPIRES: "2099-01-01T00:00:00.000Z",
};

function withIntro<T>(fn: () => T): T {
  const previous = process.env.STUDIO_INTRO_PRICING_V567C;
  process.env.STUDIO_INTRO_PRICING_V567C = "on";
  try {
    return fn();
  } finally {
    if (previous == null) delete process.env.STUDIO_INTRO_PRICING_V567C;
    else process.env.STUDIO_INTRO_PRICING_V567C = previous;
  }
}

test("isolated certification stays closed without the flag and never fakes billing", () => {
  assert.equal(isolatedCertificationAllowed(ISOLATED_CERT_EMAIL, {}), false);
  assert.equal(isolatedCertificationAllowed(ISOLATED_CERT_EMAIL, certEnv), true);
  assert.equal(isolatedCertificationAllowed("klant@example.com", certEnv), false);
  assert.equal(isolatedCertificationPaidAllowed(ISOLATED_CERT_EMAIL, certEnv), false);
  assert.equal(isolatedCertificationChatCeilings(ISOLATED_CERT_EMAIL, certEnv)?.plan, ISOLATED_CERT_CHAT_PLAN);
  assert.equal(isolatedCertificationChatCeilings(ISOLATED_CERT_EMAIL, certEnv)?.totalUsd, 2);
  assert.equal(customerLlmAllowedFor(ISOLATED_CERT_EMAIL, certEnv), true);
  assert.equal(STUDIO_COMMERCIAL_OWNER_APPROVAL.yearlyCheckout, false);
  assert.equal(isNewStudioYearlyCheckoutEnabled({ STUDIO_SUBSCRIPTION_CHECKOUT_ENABLED: "1" }), false);
});

test("canceled billing certification waits for owner approval before paid generation", () => {
  const previous = { ...process.env };
  process.env.STUDIO_ISOLATED_CERT_576D = "1";
  process.env.STUDIO_ISOLATED_CERT_576D_EXPIRES = "2099-01-01T00:00:00.000Z";
  delete process.env.STUDIO_ISOLATED_CERT_576D_PAID;
  try {
    const blocked = liveProductionGate({ email: ISOLATED_CERT_EMAIL, role: "user", confirmed: true, catalogPriced: true });
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.code, "CERT_APPROVAL_REQUIRED");
  } finally {
    process.env.STUDIO_ISOLATED_CERT_576D = previous.STUDIO_ISOLATED_CERT_576D;
    process.env.STUDIO_ISOLATED_CERT_576D_EXPIRES = previous.STUDIO_ISOLATED_CERT_576D_EXPIRES;
    if (previous.STUDIO_ISOLATED_CERT_576D == null) delete process.env.STUDIO_ISOLATED_CERT_576D;
    if (previous.STUDIO_ISOLATED_CERT_576D_EXPIRES == null) delete process.env.STUDIO_ISOLATED_CERT_576D_EXPIRES;
  }
});

test("affiliate film quote includes variants, dialogue, Eva, QC, music and website montage", () => {
  withIntro(() => {
    const intent = readCustomerIntent(FILM_BRIEF, "nl");
    assert.equal(intent.parts.includes("speak"), true);
    assert.equal(intent.parts.includes("dialogue"), true);
    assert.equal(isAffiliateFilmBrief(FILM_BRIEF), true);
    const proposal = buildCustomerProposal({
      messages: [FILM_BRIEF],
      references: [
        { kind: "character", id: "cheff", name: "CHEFF" },
        { kind: "character", id: "designer", name: "DESIGNER" },
        { kind: "character", id: "rasta", name: "RASTA" },
      ],
      locale: "nl",
    });
    const budgetA = affiliateFilmBudgetA();
    const budgetB = affiliateFilmBudgetB();
    assert.equal(proposal.shots.length, 5);
    assert.equal(proposal.totalHc, budgetB.nominalHc);
    assert.equal(proposal.totalHc > 466, true);
    assert.equal(budgetB.nominalHc > budgetA.nominalHc, true);
    assert.equal(proposal.costs.some((line) => line.id === "designer-realistic"), true);
    assert.equal(proposal.costs.some((line) => line.id === "rasta-realistic"), true);
    assert.equal(proposal.costs.some((line) => line.id === "voice-eva"), true);
    assert.equal(proposal.costs.some((line) => line.id === "website-upload" && line.hc === 0), true);
    assert.equal(proposal.questions.some((question) => /affiliatewebsite/i.test(question)), true);
    assert.equal(proposal.providerCalls, 0);
    assert.equal(proposal.hcConsumed, 0);
    assert.equal(affiliateCharacterProposals().eva.voice.voiceId, "fhanKiMm3UwoLV7DVYQm");
    assert.equal(affiliateCharacterProposals().paidGenerationStarted, false);
    assert.match(proposal.shots[1]?.gaze ?? "", /Geen portaal/);
  });
});
