"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  BECOME_AFFILIATE_HREF,
  CENTRAL_AFFILIATE_DASHBOARD_HREF,
} from "@/lib/affiliate/studio-ecosystem-nav";
import { ECOSYSTEM_PRODUCTS, ecosystemProductHref } from "@/lib/ecosystem-navigation/contract";
import { invalidateAuthSessionCache } from "@/lib/auth-session-client";

export default function AccountPage() {
  const [affiliateHref, setAffiliateHref] = useState(BECOME_AFFILIATE_HREF);
  const [affiliateNote, setAffiliateNote] = useState("Deelname loopt via het bestaande HomeCheff-programma. Er wordt niemand automatisch aangemeld.");

  useEffect(() => {
    void fetch("/api/me/affiliate/self", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as { dashboardAccess?: boolean; loggedIn?: boolean } | null;
        if (!body) return;
        if (body.dashboardAccess) {
          setAffiliateHref(CENTRAL_AFFILIATE_DASHBOARD_HREF);
          setAffiliateNote("Je dashboard staat bij HomeCheff. Studio maakt hier geen tweede overzicht.");
        } else if (body.loggedIn) {
          setAffiliateNote("Je bent ingelogd. Een affiliatelink verschijnt pas als het bestaande programma toegang geeft.");
        }
      })
      .catch(() => undefined);
  }, []);

  async function signOut() {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ecosystem: false }),
    }).catch(() => undefined);
    invalidateAuthSessionCache();
    window.location.href = "/login?next=%2Fstudio%2Fapp";
  }

  return (
    <main>
      <h1>Account</h1>
      <h2>Mijn account</h2>
      <div className="s2-grid">
        <Link className="s2-card" href="/account"><div className="s2-cap"><strong>Mijn profiel</strong></div></Link>
        <Link className="s2-card" href="/account/credits"><div className="s2-cap"><strong>Mijn HC en transacties</strong></div></Link>
        <Link className="s2-card" href="/pricing"><div className="s2-cap"><strong>Mijn abonnement</strong></div></Link>
        <Link className="s2-card" href="/account/usage"><div className="s2-cap"><strong>Mijn opslag</strong></div></Link>
      </div>
      <h2>Verdienen</h2>
      <a className="s2-card" href={affiliateHref}>
        <div className="s2-cap">
          <strong>Affiliate en verdiensten</strong>
          <div className="s2-muted">{affiliateNote}</div>
        </div>
      </a>
      <h2>Meer van HomeCheff</h2>
      <div className="s2-grid">
        {ECOSYSTEM_PRODUCTS.filter((product) => product.id !== "studio").map((product) => (
          <a key={product.id} className="s2-card" href={product.id === "affiliate" ? affiliateHref : ecosystemProductHref(product, "account_menu")}>
            <div className="s2-cap"><strong>{product.compactName}</strong><div className="s2-muted">{product.benefit}</div></div>
          </a>
        ))}
      </div>
      <h2>Ondersteuning</h2>
      <div className="s2-grid">
        <Link className="s2-card" href="/help"><div className="s2-cap"><strong>Help</strong></div></Link>
        <a className="s2-card" href="mailto:support@homecheff.eu"><div className="s2-cap"><strong>Contact</strong></div></a>
        <Link className="s2-card" href="/privacy"><div className="s2-cap"><strong>Privacy</strong></div></Link>
        <Link className="s2-card" href="/terms"><div className="s2-cap"><strong>Voorwaarden</strong></div></Link>
        <Link className="s2-card" href="/cookies"><div className="s2-cap"><strong>Cookies</strong></div></Link>
      </div>
      <div className="s2-actions">
        <button type="button" className="s2-quiet" onClick={() => void signOut()}>Uitloggen</button>
      </div>
      <p className="s2-muted">Uitloggen sluit de Studio-sessie. Het centrale HomeCheff-account blijft bestaan.</p>
    </main>
  );
}
