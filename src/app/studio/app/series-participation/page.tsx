"use client";

import { useEffect, useMemo, useState } from "react";
import { DEFAULT_VIP26_SERIES_RULES, evaluateVip26Eligibility, vip26SeriesPubliclyActive } from "@/lib/studio-vip26-series";

const STEPS = [
  "Interesse aangeven",
  "Bedrijfsgegevens controleren",
  "Producten selecteren",
  "Bedrijfsfoto’s toevoegen",
  "Locatie toevoegen",
  "Eventueel gezichtsfoto toevoegen",
  "Gewenste bedrijfsvermelding vastleggen",
  "Toestemmingen vastleggen",
  "Aanvraag versturen",
  "HomeCheff beoordeelt het voorstel",
];

export default function SeriesParticipationPage() {
  const [step, setStep] = useState(0);
  const [businessName, setBusinessName] = useState("");
  const [region, setRegion] = useState("");
  const [products, setProducts] = useState("");
  const [mention, setMention] = useState("");
  const [permission, setPermission] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [sellerNote, setSellerNote] = useState("Ondernemerskoppeling wordt geladen.");
  useEffect(() => {
    void fetch("/api/studio/vip26-series")
      .then((response) => response.json())
      .then((body: { seller?: { hasSellerProfile?: boolean; companyName?: string | null; subscriptionActive?: boolean } | null; eligibility?: { reason?: string } }) => {
        if (body.seller?.hasSellerProfile) {
          setSellerNote(`Gekoppeld aan marktplaatsprofiel${body.seller.companyName ? ` ${body.seller.companyName}` : ""}. Abonnement actief: ${body.seller.subscriptionActive ? "ja" : "nee"}. Publieke deelname blijft uit.`);
        } else {
          setSellerNote("Geen actief marktplaats-ondernemersprofiel gevonden. Er is geen tweede VIP26-systeem aangemaakt.");
        }
      })
      .catch(() => setSellerNote("Ondernemerskoppeling is nu niet beschikbaar. Publieke deelname blijft uit."));
  }, []);
  const eligibility = useMemo(() => evaluateVip26Eligibility({
    activeVip26: false,
    businessProfileComplete: Boolean(businessName && region),
    realOfferAvailable: Boolean(products),
    referencesAvailable: false,
    permissionRecorded: permission,
    homecheffApproved: false,
  }), [businessName, region, products, permission]);

  function saveLocal() {
    window.localStorage.setItem("hc-vip26-series-draft", JSON.stringify({
      businessName, region, products, mention, permission, step, submitted: false, publicActivation: false,
    }));
  }

  return (
    <main className="s2-review" style={{ paddingBottom: "calc(var(--nav-h) + 32px)" }}>
      <h1>Jouw bedrijf in de serie</h1>
      <p>Jouw bedrijf in de HomeCheff-serie</p>
      <p>Deze mogelijkheid is voorbereid en nog niet publiek actief.</p>
      <p>Publiek actief: {vip26SeriesPubliclyActive() ? "ja" : "nee"}</p>
      <p>{sellerNote}</p>
      <p>Eerste praktijkcase: Demy van Sweet & Salt. Klant-HC blijft 0.</p>
      <ol>
        {STEPS.map((label, index) => <li key={label} aria-current={index === step ? "step" : undefined}>{label}</li>)}
      </ol>
      {step === 1 ? <label>Bedrijfsnaam<input value={businessName} onChange={(event) => setBusinessName(event.target.value)} /></label> : null}
      {step === 1 ? <label>Regio<input value={region} onChange={(event) => setRegion(event.target.value)} /></label> : null}
      {step === 2 ? <label>Producten<input value={products} onChange={(event) => setProducts(event.target.value)} /></label> : null}
      {step === 3 ? <label>Bedrijfsfoto’s<input type="file" accept="image/*" multiple /></label> : null}
      {step === 4 ? <label>Locatiefoto’s<input type="file" accept="image/*" multiple /></label> : null}
      {step === 5 ? <label>Gezichtsfoto, optioneel<input type="file" accept="image/*" /></label> : null}
      {step === 6 ? <label>Gewenste bedrijfsvermelding<input value={mention} onChange={(event) => setMention(event.target.value)} /></label> : null}
      {step === 7 ? <label><input type="checkbox" checked={permission} onChange={(event) => setPermission(event.target.checked)} /> Ik geef toestemming voor het afgesproken gebruik. Ontbrekende toestemming blijft open.</label> : null}
      <p>Ontbrekend voor deelname: {eligibility.missing.join(", ") || "niets"}</p>
      <p>Klant-HC wordt niet afgeschreven. Productie komt uit een apart marketingbudget.</p>
      <div className="s2-actions">
        <button type="button" className="s2-quiet" disabled={step === 0} onClick={() => setStep((value) => Math.max(0, value - 1))}>Vorige</button>
        <button type="button" className="s2-quiet" disabled={step >= STEPS.length - 1} onClick={() => { saveLocal(); setStep((value) => Math.min(STEPS.length - 1, value + 1)); }}>Volgende</button>
        <button
          type="button"
          className="s2-primary"
          disabled={DEFAULT_VIP26_SERIES_RULES.publicActivation || step < 8}
          onClick={() => {
            saveLocal();
            setSubmitted(true);
          }}
        >
          Interesse lokaal vastleggen
        </button>
      </div>
      {submitted ? <p>Interesse is lokaal genoteerd. Er is geen aanvraag naar echte klanten verstuurd en geen productie gestart.</p> : null}
    </main>
  );
}
