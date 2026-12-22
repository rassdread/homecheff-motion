import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Hoe het werkt",
  description:
    "Zo werkt HomeCheff Studio: van eigen foto’s en tekst naar een video, met lokale bewerkingen en optionele AI-stappen die HC gebruiken.",
  path: "/hoe-het-werkt",
  locale: "nl",
});

export default function HoeHetWerktLayout({ children }: { children: React.ReactNode }) {
  return children;
}
