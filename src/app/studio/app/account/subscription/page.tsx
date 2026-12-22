"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";
import { customerPlanLabel } from "@/lib/studio-2-customer-status";
import { publicMonthlyHcCopy, studioPlanEntitlements } from "@/lib/studio-plan-entitlements";

export default function SubscriptionPage() {
  const [locale] = useLocale();
  const [plan, setPlan] = useState("Onbekend");
  const [status, setStatus] = useState("");

  useEffect(() => {
    void fetch("/api/me/studio-account?view=summary", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as { account?: { studioPlan?: string; billingStatus?: string } };
        setPlan(body.account?.studioPlan ?? "Onbekend");
        setStatus(body.account?.billingStatus ?? "");
      })
      .catch(() => setPlan("Onbekend"));
  }, []);

  return (
    <main>
      <h1>{locale === "en" ? "My subscription" : "Mijn abonnement"}</h1>
      <p>{locale === "en" ? "Current plan" : "Huidig plan"}: {plan === "Onbekend" && !status ? (locale === "en" ? "Unknown" : "Onbekend") : customerPlanLabel(plan, status, locale)}</p>
      <div className="s2-stack">
        {studioPlanEntitlements().filter((row) => row.id !== "free").map((row) => (
          <div className="s2-row" key={row.id}>
            <span>{row.id}</span>
            <span>€{row.monthlyPriceEur} · {row.storageGb} GB · {publicMonthlyHcCopy(row, locale === "en" ? "en" : "nl")}</span>
          </div>
        ))}
      </div>
      <p className="s2-muted">{locale === "en" ? "These catalog prices stay unpublished as a new Stripe charge until the live Price IDs match. This page does not start a payment." : "Deze catalogusprijzen worden pas als nieuwe Stripe-afschrijving gebruikt wanneer de live Price IDs overeenkomen. Op deze pagina start geen betaling."}</p>
      <p className="s2-muted"><Link href="/pricing">{locale === "en" ? "Pricing" : "Prijzen"}</Link></p>
    </main>
  );
}
