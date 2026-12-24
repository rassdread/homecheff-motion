import assert from "node:assert/strict";
import test from "node:test";
import { customerFacingIncludedMonthlyHc, deliveredMonthlyHc, publicMonthlyHcCopy, studioPlanEntitlements, subscriptionHcGrantEnabled } from "./studio-plan-entitlements";
import { decideSubscriptionHcGrant } from "./studio-subscription-hc-grant";

test("published catalog keeps 900 1800 5000 while the local Studio mint stays off", () => {
  const plans = studioPlanEntitlements({});
  assert.equal(plans.find((plan) => plan.id === "creator")?.catalogMonthlyHc, 900);
  assert.equal(plans.find((plan) => plan.id === "pro")?.catalogMonthlyHc, 1800);
  assert.equal(plans.find((plan) => plan.id === "studio")?.catalogMonthlyHc, 5000);
  assert.equal(plans.find((plan) => plan.id === "creator")?.deliveredMonthlyHc, 0);
  assert.equal(subscriptionHcGrantEnabled({}), false);
  assert.equal(customerFacingIncludedMonthlyHc("creator"), 900);
  assert.match(publicMonthlyHcCopy(plans[1]!), /900 HC per maand inbegrepen/);
  assert.doesNotMatch(publicMonthlyHcCopy(plans[1]!), /nog niet actief/);
});

test("grant flag can deliver catalog HC without changing published prices", () => {
  const env = { STUDIO_SUBSCRIPTION_HC_GRANT_ENABLED: "1" };
  assert.equal(deliveredMonthlyHc("creator", env), 900);
  const first = decideSubscriptionHcGrant({ plan: "pro", invoiceId: "in_1", env });
  assert.equal(first.grantHc, 1800);
  const duplicate = decideSubscriptionHcGrant({
    plan: "pro",
    invoiceId: "in_1",
    alreadyGrantedInvoiceIds: ["in_1"],
    env,
  });
  assert.equal(duplicate.grantHc, 0);
  assert.equal(duplicate.reason, "DUPLICATE_INVOICE");
});

test("disabled grant never mints HC", () => {
  const decision = decideSubscriptionHcGrant({ plan: "studio", invoiceId: "in_2", env: {} });
  assert.equal(decision.grantHc, 0);
  assert.equal(decision.reason, "GRANT_DISABLED");
});
