/**
 * Shielded temporary certification for the intelligent AI director.
 * Steve keeps billingStatus canceled. No Stripe payment is registered.
 * Chat uses the same Creator budget as an active subscription.
 * Paid generation, when later approved, spends only the isolated StudioWallet.
 * The central 2356 HC wallet stays untouched.
 */

import { customerChatBudgetFor } from "@/lib/studio-customer-chat-budget";

export const ISOLATED_CERT_EMAIL = "steve@homecheff.eu";
export const ISOLATED_CERT_FLAG = "STUDIO_ISOLATED_CERT_576D";
export const ISOLATED_CERT_EXPIRES = "STUDIO_ISOLATED_CERT_576D_EXPIRES";
export const ISOLATED_CERT_PAID_FLAG = "STUDIO_ISOLATED_CERT_576D_PAID";
export const ISOLATED_CERT_PAID_EXPIRES = "STUDIO_ISOLATED_CERT_576D_PAID_EXPIRES";
export const ISOLATED_CERT_CHAT_PLAN = "creator";
export const ISOLATED_CERT_MEDIA_CEILING_USD = 8;
export const ISOLATED_CERT_RESERVATION_PREFIX = "isolated-cert:";

function emailAllowed(email?: string | null): boolean {
  return (email ?? "").trim().toLowerCase() === ISOLATED_CERT_EMAIL;
}

function flagOpen(flag: string, expiresKey: string, env: NodeJS.ProcessEnv, now: number): boolean {
  if (env[flag] !== "1") return false;
  const expires = env[expiresKey]?.trim() ?? "";
  const expiresAt = Date.parse(expires);
  return Boolean(expires) && Number.isFinite(expiresAt) && expiresAt > now;
}

export function isolatedCertificationAllowed(
  email?: string | null,
  env: NodeJS.ProcessEnv = process.env,
  now = Date.now(),
): boolean {
  return flagOpen(ISOLATED_CERT_FLAG, ISOLATED_CERT_EXPIRES, env, now) && emailAllowed(email);
}

export function isolatedCertificationPaidAllowed(
  email?: string | null,
  env: NodeJS.ProcessEnv = process.env,
  now = Date.now(),
): boolean {
  return isolatedCertificationAllowed(email, env, now)
    && flagOpen(ISOLATED_CERT_PAID_FLAG, ISOLATED_CERT_PAID_EXPIRES, env, now);
}

export function isolatedCertificationChatCeilings(
  email?: string | null,
  env: NodeJS.ProcessEnv = process.env,
): { plan: typeof ISOLATED_CERT_CHAT_PLAN; totalUsd: number; dailyUsd: number } | null {
  if (!isolatedCertificationAllowed(email, env)) return null;
  const budget = customerChatBudgetFor(ISOLATED_CERT_CHAT_PLAN);
  return { plan: ISOLATED_CERT_CHAT_PLAN, totalUsd: budget.monthlyUsd, dailyUsd: budget.dailyUsd };
}

export function isolatedCertificationReservationId(ledgerId: string, quoteHash: string): string {
  return `${ISOLATED_CERT_RESERVATION_PREFIX}${ledgerId}:${quoteHash}`;
}

export function isIsolatedCertificationReservation(reservationId?: string | null): boolean {
  return Boolean(reservationId?.startsWith(ISOLATED_CERT_RESERVATION_PREFIX));
}
