/**
 * One local test customer, on this machine only.
 * Production, a public host, and any other account stay on the normal login.
 */

import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";

export const LOCAL_TEST_CUSTOMER_EMAIL = "steve@homecheff.eu";
export const LOCAL_TEST_CUSTOMER_CENTRAL_ID = "local-steve-homecheff";

function hostName(value: string | null): string {
  return (value ?? "").split(",")[0]?.trim().split(":")[0]?.toLowerCase() ?? "";
}

export function localTestCustomerAllowed(input: { host: string | null; forwardedHost?: string | null }): boolean {
  if (!localCreativeFixtureEnabled()) return false;
  try {
    assertLocalTestDatabase();
  } catch {
    return false;
  }
  const host = hostName(input.host);
  if (host !== "localhost" && host !== "127.0.0.1") return false;
  const forwarded = hostName(input.forwardedHost ?? null);
  if (forwarded && forwarded !== "localhost" && forwarded !== "127.0.0.1") return false;
  return true;
}
