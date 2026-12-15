"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  BECOME_AFFILIATE_HREF,
  CENTRAL_AFFILIATE_DASHBOARD_HREF,
} from "@/lib/affiliate/studio-ecosystem-nav";

type Dash = {
  ok?: boolean;
  code?: string;
  affiliateCentralUserId?: string;
  kpis?: {
    pendingCents: number;
    availableCents: number;
    paidCents: number;
    totalEarnedCents: number;
  };
};

function eur(cents: number) {
  return `€${(cents / 100).toFixed(2)}`;
}

export default function AffiliatePage() {
  const [state, setState] = useState<"unknown" | "guest" | "inactive" | "active">("unknown");
  const [dash, setDash] = useState<Dash | null>(null);
  const [copied, setCopied] = useState("");

  useEffect(() => {
    void fetch("/api/me/affiliate/self", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as { loggedIn?: boolean; dashboardAccess?: boolean } | null;
        if (!body?.loggedIn) {
          setState("guest");
          return;
        }
        if (!body.dashboardAccess) {
          setState("inactive");
          return;
        }
        setState("active");
        const dashResponse = await fetch("/api/me/affiliate/dashboard?source=studio", {
          credentials: "include",
          cache: "no-store",
        });
        const payload = (await dashResponse.json().catch(() => null)) as Dash | null;
        if (dashResponse.ok && payload?.kpis) setDash(payload);
      })
      .catch(() => setState("unknown"));
  }, []);

  const href = state === "active" ? CENTRAL_AFFILIATE_DASHBOARD_HREF : BECOME_AFFILIATE_HREF;
  const referral =
    dash?.affiliateCentralUserId
      ? `https://studio.homecheff.eu/?ref=${encodeURIComponent(dash.affiliateCentralUserId)}`
      : null;

  return (
    <main>
      <p><Link href="/studio/app/account">Account</Link></p>
      <h1>Affiliate en verdiensten</h1>
      {state === "guest" ? <p>Log in om je affiliatestatus te zien.</p> : null}
      {state === "inactive" ? <p>Je hebt nog geen affiliate-dashboard. Aanmelden loopt via het bestaande HomeCheff-programma. Studio maakt niemand automatisch affiliate.</p> : null}
      {state === "active" ? <p>Je bent affiliate. Cijfers komen alleen uit het bestaande dashboard.</p> : null}
      {state === "unknown" ? <p>De affiliatestatus is nu niet beschikbaar. Er worden geen cijfers verzonnen.</p> : null}
      {dash?.kpis ? (
        <div className="s2-stack">
          <div className="s2-row"><span>Totaal</span><span>{eur(dash.kpis.totalEarnedCents)}</span></div>
          <div className="s2-row"><span>In afwachting</span><span>{eur(dash.kpis.pendingCents)}</span></div>
          <div className="s2-row"><span>Beschikbaar</span><span>{eur(dash.kpis.availableCents)}</span></div>
          <div className="s2-row"><span>Uitbetaald</span><span>{eur(dash.kpis.paidCents)}</span></div>
        </div>
      ) : null}
      {referral ? <p className="s2-muted">{referral}</p> : null}
      <div className="s2-actions">
        <a className="s2-primary" href={href}>{state === "active" ? "Open dashboard" : "Naar het programma"}</a>
        {referral ? (
          <button
            type="button"
            className="s2-quiet"
            onClick={() => {
              void navigator.clipboard.writeText(referral).then(() => setCopied("Link gekopieerd."));
            }}
          >
            Link kopiëren
          </button>
        ) : null}
      </div>
      {copied ? <p>{copied}</p> : null}
      <p className="s2-muted">Deze pagina verandert geen commissieafspraak en start geen Stripe-onboarding.</p>
    </main>
  );
}
