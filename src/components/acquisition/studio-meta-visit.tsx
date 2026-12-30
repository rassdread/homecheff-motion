"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { hasStudioMetaConsent, readMetaAdClick, studioMetaPage, STUDIO_META_CONSENT_EVENT } from "@/lib/acquisition/studio-meta-policy";
import { rememberStudioMetaClick } from "@/lib/acquisition/studio-meta-consent-client";

export function StudioMetaVisit() {
  const pathname = usePathname();
  const last = useRef<{ path: string | null; sent: boolean }>({ path: null, sent: false });

  useEffect(() => {
    if (last.current.path !== pathname) last.current = { path: pathname, sent: false };
    const page = studioMetaPage(pathname);
    if (!page) return;
    const send = () => {
      if (last.current.sent || !hasStudioMetaConsent(document.cookie)) return;
      last.current.sent = true;
      const currentClick = new URLSearchParams(location.search).get("fbclid");
      const fbclid = readMetaAdClick(currentClick);
      rememberStudioMetaClick(currentClick);
      // Only our first-party collector receives the allowlisted page and optional
      // click ID. No Meta script runs in the Studio browser.
      void fetch("/api/acquisition/studio-visit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        referrerPolicy: "no-referrer",
        keepalive: true,
        body: JSON.stringify({ path: page.path, navigationId: crypto.randomUUID(), fbclid }),
      }).catch(() => undefined);
    };
    send();
    window.addEventListener(STUDIO_META_CONSENT_EVENT, send);
    return () => window.removeEventListener(STUDIO_META_CONSENT_EVENT, send);
  }, [pathname]);

  return null;
}
