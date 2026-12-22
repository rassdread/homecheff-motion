import type { Metadata } from "next";
import { buildNoIndexMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = {
  ...buildNoIndexMetadata(),
  title: { absolute: "Inloggen | HomeCheff Studio" },
  description: "Log in op HomeCheff Studio om je projecten, bibliotheek en downloads te openen.",
  alternates: { canonical: "/login" },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
