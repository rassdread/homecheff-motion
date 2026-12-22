import { JsonLd } from "@/components/seo/json-ld";
import { CommercialSeoEnrichment } from "@/components/seo/commercial-seo-enrichment";
import { getAuthenticatedUser } from "@/server/auth/session";
import { buildSoftwareApplicationJsonLd } from "@/lib/seo/structured-data";
import { PUBLIC_PAGE_SEO } from "@/lib/seo/public-pages";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

const seo = PUBLIC_PAGE_SEO.motion;
const motionDescription =
  "Maak van stilstaande foto’s AI-beweging voor social en campagnes. Nieuwe animatie gebruikt HC. Bestaande lokale bewerkingen starten geen nieuwe betaalde generatie.";

export const metadata = buildPageMetadata({
  title: "Foto’s animeren met AI",
  description: motionDescription,
  path: seo.path,
  locale: "nl",
});

const MOTION_SCHEMA = [
  buildSoftwareApplicationJsonLd({
    path: seo.path,
    name: "HomeCheff Studio — foto’s animeren",
    description: motionDescription,
    featureList: [
      "Foto’s omzetten naar AI-beweging",
      "Koppeling met storyboardscènes",
      "Export voor social en campagnes",
      "HC voor nieuwe AI-animatie",
    ],
  }),
];

export default async function MotionLayout({ children }: { children: React.ReactNode }) {
  const user = await getAuthenticatedUser();
  return (
    <>
      <JsonLd data={MOTION_SCHEMA} />
      {children}
      {user ? null : <CommercialSeoEnrichment variant="motion" />}
    </>
  );
}
