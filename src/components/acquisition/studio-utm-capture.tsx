"use client";

import { useEffect, useRef } from "react";
import { useLocale } from "@/i18n/client";
import {
  captureStudioUtmFirstTouch,
  clearPersistedStudioUtm,
  hasStudioUtmSignal,
} from "@/lib/acquisition/utm-persistence";
import { readStudioCookieConsent, STUDIO_COOKIE_CONSENT_KEY } from "@/components/layout/studio-cookie-banner";

/**
 * Captures first-touch UTMs only after optional cookie consent.
 */
export function StudioUtmCapture() {
  const [locale] = useLocale();
  const announcedCapture = useRef<string | null>(null);
  useEffect(() => {
    const run = () => {
      if (readStudioCookieConsent() !== "optional") {
        clearPersistedStudioUtm();
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const capture = captureStudioUtmFirstTouch(params, window.location.pathname, locale === "nl" ? "nl" : "en");
      if (!hasStudioUtmSignal(capture) || !capture) return;

      const w = window as Window & {
        gtag?: (...args: unknown[]) => void;
        dataLayer?: Record<string, unknown>[];
      };
      const canEmitAnalytics = typeof w.gtag === "function" || Array.isArray(w.dataLayer);
      if (!canEmitAnalytics || announcedCapture.current === capture.captured_at) return;
      announcedCapture.current = capture.captured_at;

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
    const clearIfRevokedInAnotherTab = (event: StorageEvent) => {
      if ((event.key === STUDIO_COOKIE_CONSENT_KEY || event.key === null)
        && readStudioCookieConsent() !== "optional") clearPersistedStudioUtm();
    };
    run();
    window.addEventListener("studio-cookie-consent", run);
    window.addEventListener("storage", clearIfRevokedInAnotherTab);
    return () => {
      window.removeEventListener("studio-cookie-consent", run);
      window.removeEventListener("storage", clearIfRevokedInAnotherTab);
    };
  }, [locale]);

  return null;
}
