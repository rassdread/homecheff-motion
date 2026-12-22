"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";

export const STUDIO_COOKIE_CONSENT_KEY = "hc_studio_cookie_consent_v1";

export type StudioCookieConsent = "essential" | "optional";

export function readStudioCookieConsent(): StudioCookieConsent | null {
  if (typeof window === "undefined") return null;
  const stored = window.localStorage.getItem(STUDIO_COOKIE_CONSENT_KEY);
  return stored === "optional" || stored === "essential" ? stored : null;
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener("studio-cookie-consent", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener("studio-cookie-consent", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

export function StudioCookieBanner() {
  const choice = useSyncExternalStore(subscribe, readStudioCookieConsent, () => "essential" as StudioCookieConsent);

  function save(next: StudioCookieConsent) {
    window.localStorage.setItem(STUDIO_COOKIE_CONSENT_KEY, next);
    window.dispatchEvent(new Event("studio-cookie-consent"));
  }

  if (choice) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t border-zinc-200 bg-white p-4 shadow-lg">
      <div className="mx-auto flex max-w-4xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-zinc-700">
          Studio gebruikt noodzakelijke sessiecookies. Optionele campagnecookies zetten we alleen na toestemming.{" "}
          <Link href="/cookies" className="underline">Cookie-uitleg</Link>
        </p>
        <div className="flex gap-2">
          <button type="button" className="rounded border px-3 py-2 text-sm" onClick={() => save("essential")}>Alleen noodzakelijk</button>
          <button type="button" className="rounded bg-zinc-900 px-3 py-2 text-sm text-white" onClick={() => save("optional")}>Optioneel toestaan</button>
        </div>
      </div>
    </div>
  );
}
