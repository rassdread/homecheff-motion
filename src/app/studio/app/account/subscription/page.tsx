"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";
import { customerPlanLabel } from "@/lib/studio-2-customer-status";
import { publicMonthlyHcCopy, studioPlanEntitlements } from "@/lib/studio-plan-entitlements";

const PLAN_NAMES = { creator: "Creator", pro: "Pro", studio: "Studio" } as const;

export default function SubscriptionPage() {
  const [locale] = useLocale();
  const en = locale === "en";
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
      <h1>{en ? "My subscription" : "Mijn abonnement"}</h1>
      <p>{en ? "Current plan" : "Huidig plan"}: {plan === "Onbekend" && !status ? (en ? "Unknown" : "Onbekend") : customerPlanLabel(plan, status, locale)}</p>
      <div className="s2-plan-grid">
        {studioPlanEntitlements().filter((row) => row.id !== "free").map((row) => (
          <article className="s2-plan" key={row.id}>
            <strong>{PLAN_NAMES[row.id as keyof typeof PLAN_NAMES] ?? row.id}</strong>
            <div className="s2-price">€{row.monthlyPriceEur}</div>
            <p className="s2-muted">{en ? "per month" : "per maand"} · €{row.yearlyPriceEur} {en ? "per year" : "per jaar"}</p>
            <p>{row.storageGb} GB</p>
            <p className="s2-muted">{publicMonthlyHcCopy(row, en ? "en" : "nl")}</p>
          </article>
        ))}
      </div>
      <p className="s2-muted">{en ? "This page does not start a payment. Your current plan stays as it is." : "Op deze pagina start geen betaling. Je huidige plan blijft staan."}</p>
      <p className="s2-muted"><Link href="/pricing">{en ? "Pricing" : "Prijzen"}</Link></p>
    </main>
  );
}
