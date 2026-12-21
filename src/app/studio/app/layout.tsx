import { buildNoIndexMetadata } from "@/lib/seo/site-metadata";

export const metadata = buildNoIndexMetadata();

export default function StudioAppLayout({ children }: { children: React.ReactNode }) {
  return children;
}
