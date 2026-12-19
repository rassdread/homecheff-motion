"use client";

import Link from "next/link";
import { useLocale } from "@/i18n/client";
import { TikTokInternalGate } from "@/components/studio-2/tiktok-internal-gate";

const STEPS = [
  "Open HomeCheff Studio.",
  "Open a project.",
  "Select an original video.",
  "Connect the TikTok account with Login Kit.",
  "Show the linked account and profile photo.",
  "Open trending commercial music.",
  "Play a real music preview.",
  "Select a track.",
  "Watch the video preview.",
  "Edit the caption.",
  "Choose privacy and interaction settings.",
  "Show commercial and AI disclosure.",
  "Give explicit consent for the chosen action.",
  "Demonstrate the Direct Post sandbox flow.",
  "Demonstrate the draft upload.",
  "Show the real status returned by TikTok.",
];

function TikTokDemoInner() {
  const [locale] = useLocale();
  const en = locale === "en";
  return (
    <main>
      <p><Link href="/studio/app/tiktok">{en ? "Back to sandbox test" : "Terug naar sandboxtest"}</Link></p>
      <h1>{en ? "TikTok app review demo" : "TikTok-appreviewdemo"}</h1>
      <p>{en ? "A real recording on studio.homecheff.eu is not possible until the callback and integration are deployed to the registered domain. This page is the recording script and a local rehearsal. Simulated TikTok success is not shown as a real API result." : "Een echte opname op studio.homecheff.eu is pas mogelijk wanneer de callback en integratie op het geregistreerde domein staan. Deze pagina is het opnamescript en een lokale repetitie. Gesimuleerd TikTok-succes wordt niet als echt API-resultaat getoond."}</p>
      <ol>
        {STEPS.map((step) => <li key={step}>{step}</li>)}
      </ol>
      <p>{en ? "Use a rights-safe original product video. Do not show secrets, tokens, or personal email addresses." : "Gebruik een rechtenveilige originele productvideo. Toon geen geheimen, tokens of persoonlijke e-mailadressen."}</p>
      <p><a href="/api/studio/tiktok/review-script">{en ? "Download recording script" : "Opnamescript downloaden"}</a></p>
    </main>
  );
}

export default function TikTokDemoPage() {
  const [locale] = useLocale();
  return (
    <TikTokInternalGate en={locale === "en"}>
      <TikTokDemoInner />
    </TikTokInternalGate>
  );
}
