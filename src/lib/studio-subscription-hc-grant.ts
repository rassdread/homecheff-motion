/**
 * Monthly subscription HC grant.
 * Default off. Idempotent per invoice. Does not migrate old balances.
 */

import { deliveredMonthlyHc, subscriptionHcGrantEnabled, type StudioPlanEntitlementId } from "@/lib/studio-plan-entitlements";

export type SubscriptionGrantDecision = {
  enabled: boolean;
  grantHc: number;
  reason: string;
  idempotencyKey: string | null;
};

export function decideSubscriptionHcGrant(input: {
  plan: StudioPlanEntitlementId;
  invoiceId: string | null | undefined;
  billingReason?: string | null;
  alreadyGrantedInvoiceIds?: string[];
  env?: NodeJS.ProcessEnv;
}): SubscriptionGrantDecision {
  const env = input.env ?? process.env;
  if (!subscriptionHcGrantEnabled(env)) {
    return { enabled: false, grantHc: 0, reason: "GRANT_DISABLED", idempotencyKey: null };
  }
  if (!input.invoiceId) {
    return { enabled: true, grantHc: 0, reason: "MISSING_INVOICE", idempotencyKey: null };
  }
  if (input.alreadyGrantedInvoiceIds?.includes(input.invoiceId)) {
    return { enabled: true, grantHc: 0, reason: "DUPLICATE_INVOICE", idempotencyKey: input.invoiceId };
  }
  const grantHc = deliveredMonthlyHc(input.plan, env);
  if (grantHc <= 0) {
    return { enabled: true, grantHc: 0, reason: "NO_PLAN_GRANT", idempotencyKey: input.invoiceId };
  }
  return {
    enabled: true,
    grantHc,
    reason: input.billingReason === "subscription_cycle" ? "MONTHLY_OR_YEARLY_CYCLE" : "FIRST_OR_UPDATE_INVOICE",
    idempotencyKey: input.invoiceId,
  };
}
