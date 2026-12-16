import { redirect } from "next/navigation";
import { StudioProductLandingPage } from "@/components/suite/studio-product-landing-page";
import { studioProductLandingConfig } from "@/lib/studio-product-landing-config";
import { signedInLegacyCustomerEntry } from "@/lib/studio-2-access";
import { getAuthenticatedUser } from "@/server/auth/session";

export default async function LibraryLandingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string" && value.trim()) search.set(key, value);
  }
  const user = await getAuthenticatedUser();
  const entry = user ? signedInLegacyCustomerEntry("/library", search) : null;
  if (entry) redirect(entry);
  return <StudioProductLandingPage config={studioProductLandingConfig("library")} />;
}
