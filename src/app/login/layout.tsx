import type { Metadata } from "next";
import { buildNoIndexMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = {
  ...buildNoIndexMetadata(),
  title: { absolute: "Inloggen | HomeCheff Studio" },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
