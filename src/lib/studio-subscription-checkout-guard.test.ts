import assert from "node:assert/strict";
import test from "node:test";
import {
  isNewStudioSubscriptionCheckoutEnabled,
  publishedSubscriptionAmountCents,
  stripeAmountMatchesPublishedCatalog,
} from "./studio-subscription-checkout-guard";

test("published catalog cents are 15 29 79 euro", () => {
  assert.equal(publishedSubscriptionAmountCents("creator", "monthly"), 1500);
  assert.equal(publishedSubscriptionAmountCents("pro", "yearly"), 29000);
  assert.equal(publishedSubscriptionAmountCents("studio", "monthly"), 7900);
});

test("legacy Stripe amounts do not match the published catalog", () => {
  assert.equal(stripeAmountMatchesPublishedCatalog({
    plan: "creator",
    interval: "monthly",
    stripeUnitAmount: 799,
  }), false);
  assert.equal(stripeAmountMatchesPublishedCatalog({
    plan: "creator",
    interval: "monthly",
    stripeUnitAmount: 1500,
  }), true);
});

test("new subscription checkout stays closed unless the owner flag is on", () => {
  assert.equal(isNewStudioSubscriptionCheckoutEnabled({}), false);
  assert.equal(isNewStudioSubscriptionCheckoutEnabled({ STUDIO_SUBSCRIPTION_CHECKOUT_ENABLED: "1" }), true);
});
