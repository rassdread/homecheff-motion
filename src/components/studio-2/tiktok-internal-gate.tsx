"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useTikTokInternalAccessState } from "@/components/studio-2/use-tiktok-internal-access";

function subscribeMounted() {
  return () => undefined;
}

export function TikTokInternalGate({ children, en }: { children: React.ReactNode; en?: boolean }) {
  const access = useTikTokInternalAccessState();
  const mounted = useSyncExternalStore(subscribeMounted, () => true, () => false);
  if (!mounted || access === "loading") {
    return (
      <main>
        <p suppressHydrationWarning>{en ? "Loading…" : "Laden…"}</p>
      </main>
    );
  }
  if (access !== "allowed") {
    return (
      <main>
        <p><Link href="/studio/app">{en ? "Back to Studio" : "Terug naar Studio"}</Link></p>
        <p>{en ? "This page is not available." : "Deze pagina is niet beschikbaar."}</p>
      </main>
    );
  }
  return <>{children}</>;
}
