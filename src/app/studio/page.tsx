import { redirect } from "next/navigation";
import { StudioLandingRoute } from "@/components/suite/studio-landing-route";
import { authenticatedStudioEntry } from "@/lib/studio-2-access";
import { getAuthenticatedUser } from "@/server/auth/session";

export default async function StudioPage({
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
  const entry = user ? authenticatedStudioEntry("/studio", search) : null;
  if (entry) redirect(entry);
  return <StudioLandingRoute />;
}
