import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { classifyChatDirectorIntent } from "./studio-chat-director";
import { readCustomerIntent } from "./studio-2-customer-intent";
import { buildCustomerProposal } from "./studio-2-customer-proposal";
import { STUDIO_COMMERCIAL_OWNER_APPROVAL } from "./studio-commercial-owner-approval";
import { isNewStudioSubscriptionCheckoutEnabled, isNewStudioYearlyCheckoutEnabled } from "./studio-subscription-checkout-guard";

const ROOT = process.cwd();
const FILM_BRIEF = "Maak een nieuwe productieversie van de bestaande affiliatefilm. CHEFF, DESIGNER en RASTA beginnen als originele mascottes, lopen samen naar een mysterieuze transformatieplek, verdwijnen volledig in rook en licht, en komen daarna tegelijk terug als fotorealistische mensen. Geen portaal. Daarna legt Eva het affiliateprogramma uit. Ongeveer 20-25 seconden, 9:16, 1080p. Hergebruik bestaande personages, stemmen en beelden. Start nog geen productie. Toon eerst het voorstel en de volledige HC-kosten.";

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

test("affiliate film brief stays a video and does not start paid generation", () => {
  const intent = readCustomerIntent(FILM_BRIEF, "nl");
  assert.equal(intent.workflow, "new_video");
  assert.equal(intent.seconds, 25);
  assert.equal(intent.aspect, "9:16");
  assert.equal(intent.parts.includes("characters"), true);
  assert.equal(intent.parts.includes("product"), false);
  assert.equal(classifyChatDirectorIntent(FILM_BRIEF), "new_idea");
  assert.notEqual(classifyChatDirectorIntent(FILM_BRIEF), "start_paid");
  assert.equal(classifyChatDirectorIntent("Start de productie."), "start_paid");
  assert.equal(readCustomerIntent("Maak van deze acht foto's één professioneel personage dat ik in mijn video's kan gebruiken.").workflow, "new_character");
});

test("customer chat quotes every 5 second 1080p block before approval", () => {
  withIntro(() => {
    const proposal = buildCustomerProposal({
      messages: [FILM_BRIEF],
      references: [
        { kind: "character", id: "cheff", name: "CHEFF" },
        { kind: "character", id: "designer", name: "DESIGNER" },
        { kind: "character", id: "rasta", name: "RASTA" },
      ],
      locale: "nl",
    });
    const motionHc = proposal.costs
      .filter((line) => line.action === "motion_render_5s_1080p_turbo" || line.action === "vidu_q3_turbo_1080p_5s")
      .reduce((sum, line) => sum + (line.hc ?? 0), 0);
    assert.equal(proposal.workflow, "new_video");
    assert.equal(motionHc, 186);
    assert.equal((proposal.totalHc ?? 0) > 0, true);
    assert.equal((proposal.totalHc ?? 0) <= 519, true);
    assert.equal(proposal.hcConsumed, 0);
    assert.equal(proposal.providerCalls, 0);
    assert.match(proposal.summary, /video|personages|aflevering/i);
  });
});

test("brand repair reply stays limited to apron QC and monthly checkout stays open", () => {
  const draft = readFileSync(join(ROOT, "src/app/api/studio/customer-chat-draft/route.ts"), "utf8");
  assert.match(draft, /schort\|apron/);
  assert.doesNotMatch(draft, /chef\|schort\|homecheff\|merk\|kwaliteit\|qc/);
  assert.equal(STUDIO_COMMERCIAL_OWNER_APPROVAL.monthlyCheckout, true);
  assert.equal(STUDIO_COMMERCIAL_OWNER_APPROVAL.yearlyCheckout, false);
  assert.equal(isNewStudioSubscriptionCheckoutEnabled({ STUDIO_SUBSCRIPTION_CHECKOUT_ENABLED: "1" }), true);
  assert.equal(isNewStudioYearlyCheckoutEnabled({ STUDIO_SUBSCRIPTION_CHECKOUT_ENABLED: "1" }), false);
});
