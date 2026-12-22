"use client";

import { useEffect } from "react";
import {
  captureStudioUtmFirstTouch,
  hasStudioUtmSignal,
} from "@/lib/acquisition/utm-persistence";
import { readStudioCookieConsent } from "@/components/layout/studio-cookie-banner";

/**
 * Captures first-touch UTMs only after optional cookie consent.
 */
export function StudioUtmCapture() {
  useEffect(() => {
    const run = () => {
      if (readStudioCookieConsent() !== "optional") return;
      const params = new URLSearchParams(window.location.search);
      const capture = captureStudioUtmFirstTouch(params, window.location.pathname);
      if (!hasStudioUtmSignal(capture) || !capture) return;

      const w = window as Window & {
        gtag?: (...args: unknown[]) => void;
        dataLayer?: Record<string, unknown>[];
      };
      const canEmitAnalytics = typeof w.gtag === "function" || Array.isArray(w.dataLayer);
      if (!canEmitAnalytics) return;

      const payload = {
        product: "studio",
        utm_source: capture.utm_source,
        utm_medium: capture.utm_medium,
        utm_campaign: capture.utm_campaign,
        utm_content: capture.utm_content,
        utm_term: capture.utm_term,
        landing_path: capture.landing_path,
      };
      try {
        if (typeof w.gtag === "function") {
          w.gtag("event", "acquisition_landing", payload);
        }
        if (!w.dataLayer) w.dataLayer = [];
        w.dataLayer.push({ event: "acquisition_landing", ...payload });
      } catch {
        /* ignore */
      }
    };
    run();
    window.addEventListener("studio-cookie-consent", run);
    return () => window.removeEventListener("studio-cookie-consent", run);
  }, []);

  return null;
}
