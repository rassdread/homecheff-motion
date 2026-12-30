"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { useLocale } from "@/i18n/client";
import { clearPersistedStudioUtm } from "@/lib/acquisition/utm-persistence";
import { saveStudioMetaConsent } from "@/lib/acquisition/studio-meta-consent-client";

export const STUDIO_COOKIE_CONSENT_KEY = "hc_studio_cookie_consent_v1";

export type StudioCookieConsent = "essential" | "optional";

export function readStudioCookieConsent(): StudioCookieConsent | null {
  if (typeof window === "undefined") return null;
  const stored = window.localStorage.getItem(STUDIO_COOKIE_CONSENT_KEY);
  return stored === "optional" || stored === "essential" ? stored : null;
}

export function saveStudioCookieConsent(choice: StudioCookieConsent | null) {
  if (choice) window.localStorage.setItem(STUDIO_COOKIE_CONSENT_KEY, choice);
  else window.localStorage.removeItem(STUDIO_COOKIE_CONSENT_KEY);
  if (choice !== "optional") {
    clearPersistedStudioUtm();
    saveStudioMetaConsent(false);
  }
  window.dispatchEvent(new Event("studio-cookie-consent"));
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener("studio-cookie-consent", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener("studio-cookie-consent", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

export function StudioCookieBanner({ metaAvailable = false }: { metaAvailable?: boolean }) {
  const [locale] = useLocale();
  const nl = locale === "nl";
  const choice = useSyncExternalStore(subscribe, readStudioCookieConsent, () => "essential" as StudioCookieConsent);

  if (choice) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t border-zinc-200 bg-white p-4 shadow-lg">
      <div className="mx-auto flex max-w-4xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-zinc-700">
          {nl
            ? "Studio gebruikt noodzakelijke sessiecookies. Optionele campagnecookies worden alleen gebruikt na toestemming."
            : "Studio uses essential session cookies. We only use optional campaign cookies with your consent."}{" "}
          {metaAvailable && (nl
            ? "Je kunt apart kiezen om openbare bezoeken en checkoutstarts met Meta te delen voor advertentiemeting. "
            : "You can separately choose to share public visits and checkout starts with Meta to measure ads. ")}
          <Link href="/cookies" className="underline">{nl ? "Cookie-uitleg" : "Cookie information"}</Link>
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="rounded border px-3 py-2 text-sm" onClick={() => saveStudioCookieConsent("essential")}>{nl ? "Alleen noodzakelijk" : "Essential only"}</button>
          <button type="button" className="rounded border px-3 py-2 text-sm" onClick={() => {
            saveStudioCookieConsent("optional");
            saveStudioMetaConsent(false);
          }}>
            {metaAvailable ? (nl ? "Campagnecookies zonder Meta" : "Campaign cookies without Meta") : (nl ? "Optioneel toestaan" : "Allow optional cookies")}
          </button>
          {metaAvailable && (
            <button type="button" className="rounded border px-3 py-2 text-sm" onClick={() => {
              saveStudioCookieConsent("optional");
              saveStudioMetaConsent(true);
            }}>{nl ? "Campagnecookies en Meta toestaan" : "Allow campaign cookies and Meta"}</button>
          )}
        </div>
      </div>
    </div>
  );
}
