/**
 * Isolated 5.73B certification.
 * Local Steve only. Records provider cost. Does not debit HC.
 * Live catalog prices stay unchanged. Production hosts stay closed.
 */

import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";

export const CERTIFICATION_573B_EMAIL = "steve@homecheff.eu";
export const CERTIFICATION_573B_MAXIMUM_USD = 5;

function localCertificationDatabase(): boolean {
  try {
    const url = new URL(process.env.DATABASE_URL ?? "");
    const localHost = url.hostname === "127.0.0.1" || url.hostname === "localhost";
    return localHost && url.pathname.includes("homecheff_phase4d1");
  } catch {
    return false;
  }
}

export function certification573bAllowed(email?: string | null): boolean {
  if (process.env.STUDIO_CERTIFICATION_573B !== "1") return false;
  if (!localCreativeFixtureEnabled()) return false;
  if (!localCertificationDatabase()) return false;
  return (email ?? "").trim().toLowerCase() === CERTIFICATION_573B_EMAIL;
}

/** Authorized live production hard cap for the 5.73E trial. Unknown cost still blocks. */
export const LIVE_PRODUCTION_MAXIMUM_USD = 2.5;

export function liveProductionBudgetUsd(email?: string | null, phaseAMaximumUsd = LIVE_PRODUCTION_MAXIMUM_USD): number {
  return certification573bAllowed(email) ? CERTIFICATION_573B_MAXIMUM_USD : phaseAMaximumUsd;
}
