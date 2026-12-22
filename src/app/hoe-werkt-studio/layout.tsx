import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Waarom HomeCheff Studio",
  description:
    "HomeCheff Studio is de CREATE-laag van het HomeCheff-ecosysteem. Maak beeld, video en promotionele content voor producten, diensten en bedrijven.",
  path: "/hoe-werkt-studio",
  locale: "nl",
});

export default function HoeWerktStudioLayout({ children }: { children: React.ReactNode }) {
  return children;
}
