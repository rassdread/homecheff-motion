"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { OFFICIAL_SUBSCRIPTION_MONTHLY_EUR } from "@/lib/studio-subscription-prices";
import { OFFICIAL_PLAN_STORAGE_GB } from "@/lib/studio-subscription-storage";

export default function SubscriptionPage() {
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
      <p><Link href="/studio/app/account">Account</Link></p>
      <h1>Mijn abonnement</h1>
      <p>Huidig plan: {plan}{status ? ` · ${status}` : ""}</p>
      <div className="s2-stack">
        <div className="s2-row"><span>Creator</span><span>€{OFFICIAL_SUBSCRIPTION_MONTHLY_EUR.creator} · {OFFICIAL_PLAN_STORAGE_GB.creator} GB</span></div>
        <div className="s2-row"><span>Pro</span><span>€{OFFICIAL_SUBSCRIPTION_MONTHLY_EUR.pro} · {OFFICIAL_PLAN_STORAGE_GB.pro} GB</span></div>
        <div className="s2-row"><span>Studio</span><span>€{OFFICIAL_SUBSCRIPTION_MONTHLY_EUR.studio} · {OFFICIAL_PLAN_STORAGE_GB.studio} GB</span></div>
      </div>
      <p className="s2-muted">Dit zijn de bestaande maandprijzen. Op deze pagina start geen betaling.</p>
      <p className="s2-muted"><Link href="/pricing">Bestaande prijspagina</Link></p>
    </main>
  );
}
