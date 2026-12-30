"use client";

import { saveStudioCookieConsent } from "@/components/layout/studio-cookie-banner";

export function StudioCookiePreferences() {
  return (
    <div className="flex flex-wrap gap-2 pt-2">
      <button type="button" className="rounded border px-3 py-2" onClick={() => saveStudioCookieConsent("essential")}>Alleen noodzakelijk</button>
      <button type="button" className="rounded border px-3 py-2" onClick={() => saveStudioCookieConsent("optional")}>Optioneel toestaan</button>
      <button type="button" className="rounded border px-3 py-2" onClick={() => saveStudioCookieConsent(null)}>Keuze intrekken</button>
    </div>
  );
}
