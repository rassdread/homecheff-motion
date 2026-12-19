import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { localTestCustomerAllowed } from "@/server/auth/local-test-customer";
import { LoginPageContent } from "@/components/auth/login-page-content";
import {
  getCentralIdentityFlags,
  isCentralSsoLive,
  isLegacyStudioLoginEnabled,
} from "@/lib/identity/flags";
import { studioLoginDestination } from "@/lib/identity/return-path";
import { canAttemptSilentSso } from "@/lib/identity/sso/silent-guard";
import { getAuthenticatedUser } from "@/server/auth/session";

type Search = Promise<{ next?: string | string[]; returnTo?: string | string[] }>;

export default async function LoginPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const rawNext = typeof sp.next === "string" ? sp.next : undefined;
  const rawReturn = typeof sp.returnTo === "string" ? sp.returnTo : undefined;
  const returnTo = studioLoginDestination(rawReturn ?? rawNext);

  const flags = getCentralIdentityFlags();
  const ssoEnabled = isCentralSsoLive(flags);
  const legacyEnabled = isLegacyStudioLoginEnabled(flags);
  void flags.CENTRAL_IDENTITY_REQUIRED;

  const user = await getAuthenticatedUser();
  if (user) {
    redirect(returnTo);
  }

  const headerList = await headers();
  const localTest = localTestCustomerAllowed({
    host: headerList.get("host"),
    forwardedHost: headerList.get("x-forwarded-host"),
  });

  // A local test server must not send the owner to the production login.
  if (ssoEnabled && !localTest) {
    const jar = await cookies();
    const header = jar
      .getAll()
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");
    if (canAttemptSilentSso(header)) {
      redirect(`/auth/sso/silent?returnTo=${encodeURIComponent(returnTo)}`);
    }
  }

  return (
    <LoginPageContent
      ssoEnabled={ssoEnabled}
      legacyEnabled={legacyEnabled}
      returnTo={returnTo}
      localTest={localTest}
    />
  );
}
