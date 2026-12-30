import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  STUDIO_COMMERCIAL_OWNER_APPROVAL,
  studioAccountantConfirmationReceived,
  studioOwnerMonthlyCheckoutApproved,
} from "./studio-commercial-owner-approval";
import {
  isNewStudioSubscriptionCheckoutEnabled,
  isNewStudioYearlyCheckoutEnabled,
} from "./studio-subscription-checkout-guard";

const ROOT = process.cwd();

test("owner approval opens monthly checkout without recording accountant confirmation", () => {
  assert.equal(studioOwnerMonthlyCheckoutApproved(), true);
  assert.equal(studioAccountantConfirmationReceived(), false);
  assert.equal(STUDIO_COMMERCIAL_OWNER_APPROVAL.accountantStatus, "PENDING_ACCOUNTANT_CONFIRMATION");
  assert.equal(STUDIO_COMMERCIAL_OWNER_APPROVAL.vatPresentation, "INCLUSIVE_PENDING_ACCOUNTANT");
  assert.equal(STUDIO_COMMERCIAL_OWNER_APPROVAL.plans.creator.monthlyPriceEur, 15);
  assert.equal(STUDIO_COMMERCIAL_OWNER_APPROVAL.plans.pro.monthlyHcGrant, 1800);
  assert.equal(STUDIO_COMMERCIAL_OWNER_APPROVAL.plans.studio.monthlyPriceEur, 79);
  assert.equal(STUDIO_COMMERCIAL_OWNER_APPROVAL.yearlyCheckout, false);
});

test("monthly checkout follows the owner flag and yearly stays off", () => {
  assert.equal(isNewStudioSubscriptionCheckoutEnabled({}), false);
  assert.equal(
    isNewStudioSubscriptionCheckoutEnabled({ STUDIO_SUBSCRIPTION_CHECKOUT_ENABLED: "1" }),
    true,
  );
  assert.equal(
    isNewStudioYearlyCheckoutEnabled({ STUDIO_SUBSCRIPTION_CHECKOUT_ENABLED: "1" }),
    false,
  );
});

test("public catalog keeps accountant VAT pending after owner approval", () => {
  const catalog = readFileSync(join(ROOT, "src/app/api/billing/catalog/route.ts"), "utf8");
  assert.match(catalog, /STUDIO_COMMERCIAL_OWNER_APPROVAL/);
  assert.match(catalog, /vatPresentation: STUDIO_COMMERCIAL_OWNER_APPROVAL\.vatPresentation/);
  assert.match(catalog, /accountantConfirmationReceived/);
  assert.equal(STUDIO_COMMERCIAL_OWNER_APPROVAL.vatPresentation, "INCLUSIVE_PENDING_ACCOUNTANT");
  const planCards = readFileSync(join(ROOT, "src/components/billing/subscription-plan-cards.tsx"), "utf8");
  assert.match(planCards, /acquisition\?\.subscriptionCheckoutEnabled === true/);
  assert.match(planCards, /acquisition\?\.yearlyCheckoutEnabled === true/);
});
