"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";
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

  const [locale] = useLocale();
  const en = locale === "en";
  const href = state === "active" ? CENTRAL_AFFILIATE_DASHBOARD_HREF : BECOME_AFFILIATE_HREF;
  const referral =
    dash?.affiliateCentralUserId
      ? `https://studio.homecheff.eu/?ref=${encodeURIComponent(dash.affiliateCentralUserId)}`
      : null;

  return (
    <main>
      <h1>{en ? "Affiliate" : "Affiliate en verdiensten"}</h1>
      {state === "guest" ? <p>{en ? "Log in to see your affiliate status." : "Log in om je affiliatestatus te zien."}</p> : null}
      {state === "inactive" ? <p>{en ? "You do not have an affiliate dashboard yet. Joining uses the existing HomeCheff programme. Studio does not make anyone an affiliate automatically." : "Je hebt nog geen affiliate-dashboard. Aanmelden loopt via het bestaande HomeCheff-programma. Studio maakt niemand automatisch affiliate."}</p> : null}
      {state === "active" ? <p>{en ? "You are an affiliate. Figures come only from the existing dashboard." : "Je bent affiliate. Cijfers komen alleen uit het bestaande dashboard."}</p> : null}
      {state === "unknown" ? <p>{en ? "Affiliate status is not available right now." : "De affiliatestatus is nu niet beschikbaar."}</p> : null}
      {dash?.kpis ? (
        <div className="s2-stack">
          <div className="s2-row"><span>{en ? "Total" : "Totaal"}</span><span>{eur(dash.kpis.totalEarnedCents)}</span></div>
          <div className="s2-row"><span>{en ? "Pending" : "In afwachting"}</span><span>{eur(dash.kpis.pendingCents)}</span></div>
          <div className="s2-row"><span>{en ? "Available" : "Beschikbaar"}</span><span>{eur(dash.kpis.availableCents)}</span></div>
          <div className="s2-row"><span>{en ? "Paid" : "Uitbetaald"}</span><span>{eur(dash.kpis.paidCents)}</span></div>
        </div>
      ) : null}
      {referral ? <p className="s2-muted">{referral}</p> : null}
      <div className="s2-actions">
        <a className="s2-primary" href={href}>{state === "active" ? (en ? "Open the dashboard" : "Open het dashboard") : (en ? "Go to the programme" : "Naar het programma")}</a>
        {referral ? (
          <button
            type="button"
            className="s2-quiet"
            onClick={() => {
              void navigator.clipboard.writeText(referral).then(() => setCopied(en ? "Link copied." : "Link gekopieerd."));
            }}
          >
            {en ? "Copy link" : "Link kopiëren"}
          </button>
        ) : null}
      </div>
      {copied ? <p>{copied}</p> : null}
      <p className="s2-muted">Deze pagina wijzigt geen verdiensten en start geen uitbetaling.</p>
    </main>
  );
}
