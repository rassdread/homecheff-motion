import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Over HomeCheff Studio",
  description:
    "HomeCheff Studio is de CREATE-laag van het HomeCheff-ecosysteem van Arrias Beheer B.V. Marktplaats, Studio en Growth hebben elk een eigen taak.",
  path: "/about",
  locale: "nl",
});

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
