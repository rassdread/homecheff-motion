/**
 * Commercial customer-chat limits.
 * Paid chat stays behind STUDIO_CUSTOMER_LLM. Production still needs explicit approval.
 */

export type CustomerChatPlanId = "free" | "creator" | "pro" | "studio" | "enterprise";

export type CustomerChatBudget = {
  monthlyUsd: number;
  dailyUsd: number;
  monthlyTurns: number;
  dailyTurns: number;
};

export const CUSTOMER_CHAT_BUDGETS: Record<CustomerChatPlanId, CustomerChatBudget> = {
  free: { monthlyUsd: 0, dailyUsd: 0, monthlyTurns: 0, dailyTurns: 0 },
  creator: { monthlyUsd: 2, dailyUsd: 0.5, monthlyTurns: 160, dailyTurns: 24 },
  pro: { monthlyUsd: 8, dailyUsd: 2, monthlyTurns: 640, dailyTurns: 80 },
  studio: { monthlyUsd: 8, dailyUsd: 2, monthlyTurns: 1600, dailyTurns: 160 },
  enterprise: { monthlyUsd: 8, dailyUsd: 2, monthlyTurns: 1600, dailyTurns: 160 },
};

export function customerChatPlanId(plan?: string | null): CustomerChatPlanId {
  if (plan === "creator" || plan === "pro" || plan === "studio" || plan === "enterprise") return plan;
  return "free";
}

export function customerChatBudgetFor(plan?: string | null): CustomerChatBudget {
  return CUSTOMER_CHAT_BUDGETS[customerChatPlanId(plan)];
}

export function publicCustomerChatCopy(plan?: string | null, locale: "nl" | "en" = "nl"): string {
  const budget = customerChatBudgetFor(plan);
  if (budget.monthlyTurns <= 0) {
    return locale === "nl"
      ? "Basisassistent zonder betaalde AI-aanroep."
      : "Basic assistant without a paid AI call.";
  }
  return locale === "nl"
    ? `${budget.monthlyTurns} AI-regiebeurten per maand, ${budget.dailyTurns} per dag. Productie pas na jouw goedkeuring.`
    : `${budget.monthlyTurns} AI director turns a month, ${budget.dailyTurns} a day. Production only after your approval.`;
}

export function customerChatBudgetAllows(input: {
  plan?: string | null;
  monthlyUsd: number;
  dailyUsd: number;
  monthlyTurns: number;
  dailyTurns: number;
  nextUsd: number;
}): { ok: true } | { ok: false; reason: "plan" | "monthly" | "daily" | "turns" } {
  const budget = customerChatBudgetFor(input.plan);
  if (budget.monthlyUsd <= 0 || budget.monthlyTurns <= 0) return { ok: false, reason: "plan" };
  if (!(input.nextUsd > 0) || !Number.isFinite(input.nextUsd)) return { ok: false, reason: "monthly" };
  if (input.monthlyUsd + input.nextUsd > budget.monthlyUsd) return { ok: false, reason: "monthly" };
  if (input.dailyUsd + input.nextUsd > budget.dailyUsd) return { ok: false, reason: "daily" };
  if (input.monthlyTurns + 1 > budget.monthlyTurns) return { ok: false, reason: "turns" };
  if (input.dailyTurns + 1 > budget.dailyTurns) return { ok: false, reason: "turns" };
  return { ok: true };
}
