"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";
import {
  saveStudioAccountMetaConsent,
  STUDIO_ACCOUNT_MARKETING_ENDPOINT,
} from "@/lib/acquisition/studio-meta-consent-client";

export function StudioAccountMarketingPreference({
  allowGrant,
  locked,
  onSavingChange,
}: {
  allowGrant: boolean;
  locked: boolean;
  onSavingChange: (saving: boolean) => void;
}) {
  const [locale] = useLocale();
  const nl = locale === "nl";
  const [granted, setGranted] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    void fetch(STUDIO_ACCOUNT_MARKETING_ENDPOINT, { cache: "no-store", signal: request.signal })
      .then(async (reply) => {
        if (reply.ok) {
          const result = await reply.json() as { granted: boolean };
          if (!request.signal.aborted) setGranted(result.granted);
        }
      }).catch(() => undefined);
    return () => request.abort();
  }, []);

  if (granted === null || (!granted && !allowGrant)) return null;
  return (
    <div className="space-y-2 border-t pt-4">
      <h3 className="font-semibold">{nl ? "Advertentiemeting voor je account" : "Ad measurement for your account"}</h3>
      <p>{nl
        ? "Je kunt Studio 30 dagen toestemming geven om productiestarts en bevestigde betalingen met Meta te delen voor advertentiemeting. Dit omvat een afgeschermde accountcode, indien beschikbaar een advertentieklik-ID, en bij betalingen het bedrag, de valuta en browserinformatie. Je projecten, prompts en betaalkaartgegevens worden niet gedeeld. Je kunt je keuze hier altijd intrekken."
        : "You can allow Studio to share production starts and confirmed payments with Meta for ad measurement for 30 days. This includes a protected account code, an ad click ID if available, and the payment amount, currency and browser information. Your projects, prompts and card details are not shared. You can withdraw here at any time."}</p>
      <button type="button" className="rounded border px-3 py-2" disabled={saving || locked} onClick={async () => {
        setSaving(true);
        onSavingChange(true);
        setError(false);
        try {
          setGranted(await saveStudioAccountMetaConsent(granted ? "withdraw" : "grant"));
        } catch {
          setError(true);
        } finally {
          setSaving(false);
          onSavingChange(false);
        }
      }}>{granted
          ? (nl ? "Toestemming voor dit account intrekken" : "Withdraw account consent")
          : (nl ? "Toestemming geven voor dit account" : "Allow ad measurement for this account")}</button>
      {error && <p role="alert">{nl ? "Je keuze is niet opgeslagen. Probeer het opnieuw." : "Your choice was not saved. Try again."}</p>}
    </div>
  );
}
