"use client";

import { STUDIO_COOKIE_CONSENT_KEY, type StudioCookieConsent } from "@/components/layout/studio-cookie-banner";

export function StudioCookiePreferences() {
  function save(next: StudioCookieConsent | null) {
    if (next) window.localStorage.setItem(STUDIO_COOKIE_CONSENT_KEY, next);
    else window.localStorage.removeItem(STUDIO_COOKIE_CONSENT_KEY);
    window.dispatchEvent(new Event("studio-cookie-consent"));
  }
  return (
    <div className="flex flex-wrap gap-2 pt-2">
      <button type="button" className="rounded border px-3 py-2" onClick={() => save("essential")}>Alleen noodzakelijk</button>
      <button type="button" className="rounded border px-3 py-2" onClick={() => save("optional")}>Optioneel toestaan</button>
      <button type="button" className="rounded border px-3 py-2" onClick={() => save(null)}>Keuze intrekken</button>
    </div>
  );
}
