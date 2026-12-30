import { redirect } from "next/navigation";
import { StudioLandingRoute } from "@/components/suite/studio-landing-route";
import { authenticatedStudioEntry } from "@/lib/studio-2-access";
import { getAuthenticatedUser } from "@/server/auth/session";
import { resolveStudioRequestLocale } from "@/i18n/request-locale";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props) {
  const locale = await resolveStudioRequestLocale();
  const { lang } = await searchParams;
  return buildPageMetadata({
    title: locale === "nl" ? "AI-productvideo maken en bewerken" : "AI product video maker and editor",
    description: locale === "nl"
      ? "Van idee of productfoto naar video met scènes, dialoog en muziek. Bekijk de kosten vooraf en bewerk ondersteunde versies via chat of de editor."
      : "Turn a brief or product photo into a video with scenes, dialogue and music. Check the price first and edit supported versions in chat or in the editor.",
    path: "/studio",
    locale,
    requestedLang: typeof lang === "string" ? lang : null,
  });
}

export default async function StudioPage({ searchParams }: Props) {
  const params = await searchParams;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string" && value.trim()) search.set(key, value);
  }
  const user = await getAuthenticatedUser();
  const entry = user ? authenticatedStudioEntry("/studio", search) : null;
  if (entry) redirect(entry);
  return <StudioLandingRoute signedIn={Boolean(user)} />;
}
