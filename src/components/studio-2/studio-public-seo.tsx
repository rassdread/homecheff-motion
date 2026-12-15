"use client";

import { usePathname } from "next/navigation";
import { CommercialSeoEnrichment } from "@/components/seo/commercial-seo-enrichment";
import { isStudioWorkspacePath } from "@/lib/studio-2-paths";

/** Marketing comparison blocks stay on the public studio page, not inside the workspace. */
export function StudioPublicSeo({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  if (isStudioWorkspacePath(pathname)) return children;
  return (
    <>
      {children}
      <CommercialSeoEnrichment variant="studio" />
    </>
  );
}
