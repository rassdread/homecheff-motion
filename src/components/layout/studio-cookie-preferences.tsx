"use client";

import { saveStudioCookieConsent, type StudioCookieConsent } from "@/components/layout/studio-cookie-banner";
import { saveStudioAccountMetaConsent, saveStudioMetaConsent } from "@/lib/acquisition/studio-meta-consent-client";
import { hasStudioMetaConsent, STUDIO_META_CONSENT_EVENT } from "@/lib/acquisition/studio-meta-policy";
import { useLocale } from "@/i18n/client";
import { useState, useSyncExternalStore } from "react";
import { StudioAccountMarketingPreference } from "@/components/acquisition/studio-account-marketing-preference";

function subscribe(onChange: () => void) {
  window.addEventListener(STUDIO_META_CONSENT_EVENT, onChange);
  window.addEventListener("focus", onChange);
  return () => {
    window.removeEventListener(STUDIO_META_CONSENT_EVENT, onChange);
    window.removeEventListener("focus", onChange);
  };
}

export function StudioCookiePreferences({
  metaAvailable,
  accountGrantAvailable,
}: {
  metaAvailable: boolean;
  accountGrantAvailable: boolean;
}) {
  const [locale] = useLocale();
  const nl = locale === "nl";
  const metaConsent = useSyncExternalStore(subscribe, () => hasStudioMetaConsent(document.cookie), () => false);
  const [savingAccount, setSavingAccount] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawFailed, setWithdrawFailed] = useState(false);
  const [accountRevision, setAccountRevision] = useState(0);
  const busy = savingAccount || withdrawing;

  async function withdrawMeta() {
    saveStudioMetaConsent(false);
    setWithdrawing(true);
    setWithdrawFailed(false);
    try {
      await saveStudioAccountMetaConsent("withdraw");
      setAccountRevision((value) => value + 1);
    } catch {
      setWithdrawFailed(true);
    } finally {
      setWithdrawing(false);
    }
  }

  function chooseCookies(choice: StudioCookieConsent | null) {
    saveStudioCookieConsent(choice);
    if (choice !== "optional") void withdrawMeta();
  }

  return (
    <div className="space-y-4 pt-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded border px-3 py-2" disabled={busy} onClick={() => chooseCookies("essential")}>{nl ? "Alleen noodzakelijk" : "Essential only"}</button>
        <button type="button" className="rounded border px-3 py-2" disabled={busy} onClick={() => chooseCookies("optional")}>{nl ? "Optioneel toestaan" : "Allow optional cookies"}</button>
        <button type="button" className="rounded border px-3 py-2" disabled={busy} onClick={() => chooseCookies(null)}>{nl ? "Keuze intrekken" : "Withdraw choice"}</button>
      </div>
      {(metaAvailable || metaConsent) && (
        <div className="space-y-2 border-t pt-4">
          <h3 className="font-semibold">{nl ? "Advertentiemeting met Meta" : "Ad measurement with Meta"}</h3>
          <p>
            {nl
              ? "Met je aparte toestemming deelt Studio openbare paginabezoeken en gestarte checkouts met Meta om advertenties te meten. Hierbij kan Studio een advertentieklik-ID, je IP-adres of browserinformatie delen. Je projecten, video’s en betaalgegevens worden niet gedeeld."
              : "With your separate consent, Studio shares public page visits and started checkouts with Meta to measure ads. This may include an ad click ID, your IP address or browser information. Your projects, videos and payment details are not shared."}
          </p>
          <p>{nl
            ? "Als je Meta-toestemming intrekt terwijl je bent ingelogd, stopt ook de advertentiemeting voor je account."
            : "Withdrawing Meta consent while signed in also stops ad measurement for your account."}</p>
          <button type="button" className="rounded border px-3 py-2" disabled={busy} onClick={() => {
            if (metaConsent) void withdrawMeta();
            else saveStudioMetaConsent(true);
          }}>
            {metaConsent
              ? (nl ? "Toestemming voor Meta intrekken" : "Withdraw Meta consent")
              : (nl ? "Advertentiemeting met Meta toestaan" : "Allow ad measurement with Meta")}
          </button>
        </div>
      )}
      {withdrawFailed && (
        <div role="alert">
          <p>{nl
            ? "Advertentiemeting in deze browser is uitgezet. Intrekking voor je account is nog niet bevestigd."
            : "Ad measurement is off in this browser. Withdrawal for your account has not been confirmed."}</p>
          <button type="button" className="rounded border px-3 py-2" disabled={busy} onClick={() => void withdrawMeta()}>
            {nl ? "Opnieuw proberen" : "Retry"}
          </button>
        </div>
      )}
      <StudioAccountMarketingPreference key={accountRevision} locked={withdrawing} allowGrant={accountGrantAvailable} onSavingChange={setSavingAccount} />
    </div>
  );
}
