import type { Metadata } from "next";
import Link from "next/link";
import { PricingPageClient } from "@/components/billing/pricing-page-client";
import { publicMonthlyHcCopy, studioHcPacks, studioPaidAiFeatures, studioPlanEntitlements, STUDIO_INCLUDED_LOCAL_FEATURES } from "@/lib/studio-plan-entitlements";
import { publicCustomerChatCopy } from "@/lib/studio-customer-chat-budget";
import { customerLlmLiveAllowed } from "@/lib/studio-2-customer-ai";
import { activeActionHc, activePresetHc } from "@/lib/studio-production-price-catalog";
import { introPricingIsActive } from "@/lib/studio-intro-pricing-catalog";
import { isNewStudioSubscriptionCheckoutEnabled } from "@/lib/studio-subscription-checkout-guard";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Prijzen",
  description:
    "HomeCheff Studio prijzen: Creator €15, Pro €29 en Studio €79 per maand, plus losse HC-pakketten. Maandelijkse HC hoort bij de centrale wallet.",
  path: "/pricing",
  locale: "nl",
});

export default function PricingPage() {
  const plans = studioPlanEntitlements();
  return (
    <>
      <section className="bg-zinc-50 text-zinc-800" data-testid="public-price-facts">
        <div className="mx-auto w-full max-w-4xl px-6 pt-10 pb-8">
        <h1 className="text-3xl font-bold text-zinc-900">Prijzen van HomeCheff Studio</h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600">
          Abonnementen geven opslag, planvoordelen en maandelijkse HC in de centrale HomeCheff-wallet.
          {isNewStudioSubscriptionCheckoutEnabled()
            ? " Maandabonnementen zijn beschikbaar. Jaarabonnementen blijven voorlopig uitgeschakeld."
            : " Nieuwe abonnementscheckout blijft gepauzeerd tot de commerciële opening."}
          {introPricingIsActive()
            ? " De actieve productietarieven staan hieronder, inclusief 1080p, stem, lipsync en geluidseffecten."
            : " Nieuwe introductieprijzen zijn voorbereid en nog niet geactiveerd."}
        </p>
        <ul className="mt-4 space-y-2 text-sm text-zinc-800">
          {plans.map((plan) => (
            <li key={plan.id}>
              <strong>{plan.id === "free" ? "Gratis" : plan.id === "creator" ? "Creator" : plan.id === "pro" ? "Pro" : "Studio"}</strong>
              {plan.id === "free"
                ? `: lokale bewerkingen van bestaand materiaal. Opslag ${plan.storageGb} GB.`
                : `: €${plan.monthlyPriceEur} per maand, €${plan.yearlyPriceEur} per jaar, ${plan.storageGb} GB opslag. ${publicMonthlyHcCopy(plan, "nl")}`}
            </li>
          ))}
          {studioHcPacks().map((pack) => (
            <li key={pack.id}>
              HC-pakket: {pack.hcGrant.toLocaleString("nl-NL")} HC voor €{pack.priceEur.toFixed(2)}.
            </li>
          ))}
        </ul>
        <h2 className="mt-8 text-xl font-semibold text-zinc-900">Wat is inbegrepen en wat kost HC?</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-zinc-800">
          {STUDIO_INCLUDED_LOCAL_FEATURES.map((item) => (
            <li key={item.id}>{item.nl} — {item.availability === "free" ? "gratis of lokaal" : "binnen een gebruikslimiet"}</li>
          ))}
          {studioPaidAiFeatures().map((item) => (
            <li key={item.id}>{item.nl} — {item.availability === "unavailable" ? "nog niet beschikbaar" : item.availability === "limited" ? "binnen een maandbudget" : "kost HC"}</li>
          ))}
        </ul>
        <h2 className="mt-8 text-xl font-semibold text-zinc-900">Inbegrepen chat</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-zinc-800">
          {plans.map((plan) => (
            <li key={plan.id}>
              {plan.id === "free" ? "Gratis" : plan.id === "creator" ? "Creator" : plan.id === "pro" ? "Pro" : "Studio"}: {customerLlmLiveAllowed() || plan.id === "free" ? publicCustomerChatCopy(plan.id, "nl") : "Basisassistent. De betaalde AI-regisseur is nog niet beschikbaar."}
            </li>
          ))}
        </ul>
        <h2 className="mt-8 text-xl font-semibold text-zinc-900">Wat kosten producties?</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-zinc-800">
          <li>Afbeelding: {activeActionHc("image_generation") ?? "ongeprijsd"} HC</li>
          <li>5 seconden 720p: {activeActionHc("motion_render_5s_720p_turbo") ?? "ongeprijsd"} HC</li>
          <li>5 seconden 1080p: {activeActionHc("motion_render_5s_1080p_turbo") ?? "nog geen klantprijs"} {activeActionHc("motion_render_5s_1080p_turbo") == null ? "" : "HC"}</li>
          <li>Stem: {activeActionHc("voice_generation") ?? "ongeprijsd"} HC</li>
          <li>Kale lipsync 5 seconden: {activeActionHc("lipsync_5s") ?? "nog geen klantprijs"} {activeActionHc("lipsync_5s") == null ? "" : "HC"}</li>
          <li>Talking avatar: {activeActionHc("lipsync_talking_avatar") ?? "ongeprijsd"} HC</li>
          <li>Muziek: {activeActionHc("music_generation") ?? "ongeprijsd"} HC</li>
          <li>Geluidseffect: {activeActionHc("sfx_generation") ?? "ongeprijsd"} HC</li>
          <li>Storyboardgeneratie: {activeActionHc("storyboard_generation") ?? "ongeprijsd"} HC</li>
          <li>Storyboardscène: {activeActionHc("scene_generation") ?? "ongeprijsd"} HC</li>
          <li>AI-beeldbewerking: {activeActionHc("image_edit") ?? "ongeprijsd"} HC</li>
          <li>AI-analyse: {activeActionHc("ai_analysis") ?? "ongeprijsd"} HC</li>
          <li>Fusion-render: {activeActionHc("fusion_render") ?? "ongeprijsd"} HC</li>
          <li>Ondertiteling transcriberen: {activeActionHc("subtitle_transcription") ?? "ongeprijsd"} HC</li>
          <li>Vertaling van videoteksten: {activeActionHc("translation_export") ?? "ongeprijsd"} HC</li>
          <li>Objectselectie of vrijstaand maken: {activeActionHc("transformation_session") ?? "ongeprijsd"} HC</li>
          <li>Tekstherkenning in een afbeelding: {activeActionHc("ocr_scan") ?? "ongeprijsd"} HC</li>
          <li>Assistant-interpretatie: inbegrepen in het AI-chatbudget, {activeActionHc("assistant_interpret") ?? 0} HC extra</li>
          <li>Studio-orchestrator: {activeActionHc("studio_orchestrator_production") ?? 0} HC extra; de productie rekent de onderliggende tarieven</li>
          <li>Lokale montage, MP4-export, lokale taalversie-herrender en download van een afgeronde productie: {activeActionHc("publish_mp4_export") ?? 0} HC</li>
          {introPricingIsActive() ? <li>Presetvoorbeeld Straatinterview: {activePresetHc("street_interview")} HC als bundel, zonder de onderliggende acties opnieuw te tellen.</li> : null}
        </ul>
        <p className="mt-4 text-sm">
          <Link href="/abonnementen" className="underline">Volledige uitleg per abonnement</Link>
          {" · "}
          <Link href="/faq" className="underline">Veelgestelde vragen</Link>
        </p>
        </div>
      </section>
      <PricingPageClient />
    </>
  );
}
