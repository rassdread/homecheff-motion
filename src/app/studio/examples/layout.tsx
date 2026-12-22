import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Studio-voorbeelden",
  description:
    "Openbare voorbeelden van HomeCheff Studio. Privéproducties en niet-vrijgegeven afleveringen staan hier niet.",
  path: "/studio/examples",
  locale: "nl",
});

export default function StudioExamplesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
