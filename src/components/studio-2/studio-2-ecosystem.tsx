"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale } from "@/i18n/client";
import {
  BECOME_AFFILIATE_HREF,
  CENTRAL_AFFILIATE_DASHBOARD_HREF,
} from "@/lib/affiliate/studio-ecosystem-nav";
import {
  ECOSYSTEM_BRAND_MARK_URL,
  ECOSYSTEM_PANEL_HEADING,
  ECOSYSTEM_PRODUCTS,
  ecosystemProductHref,
  type EcosystemProductId,
} from "@/lib/ecosystem-navigation/contract";

function menuCopy(locale: string): Record<EcosystemProductId, { title: string; line: string }> {
  const en = locale === "en";
  return {
    homecheff: { title: "HomeCheff", line: en ? "Discover local talent" : "Ontdek lokaal talent" },
    studio: { title: "Studio", line: en ? "Make videos and animations" : "Maak video's en animaties" },
    growth: { title: "Growth", line: en ? "Grow your business" : "Laat je onderneming groeien" },
    affiliate: { title: "Affiliate", line: en ? "Earn with recommendations" : "Verdien met aanbevelingen" },
  };
}

type Props = { open: boolean; onClose: () => void };

export function Studio2Ecosystem({ open, onClose }: Props) {
  const [locale] = useLocale();
  const en = locale === "en";
  const copyFor = menuCopy(locale);
  const heading = en ? "More from HomeCheff" : ECOSYSTEM_PANEL_HEADING;
  const [affiliateHref, setAffiliateHref] = useState(BECOME_AFFILIATE_HREF);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void fetch("/api/me/affiliate/self", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as { dashboardAccess?: boolean } | null;
        if (cancelled || !body || typeof body.dashboardAccess !== "boolean") return;
        if (body.dashboardAccess) {
          setAffiliateHref(CENTRAL_AFFILIATE_DASHBOARD_HREF);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <div className="s2-sheet-back" role="presentation" onClick={onClose}>
      <div
        className="s2-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={heading}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="s2-handle" />
        <h2 className="s2-menu-title">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={ECOSYSTEM_BRAND_MARK_URL} alt="" width={20} height={20} /> {heading}
        </h2>
        <ul className="s2-menu">
          {ECOSYSTEM_PRODUCTS.map((product) => {
            const href = product.id === "affiliate" ? affiliateHref : ecosystemProductHref(product, "sidebar");
            const copy = copyFor[product.id];
            const current = product.id === "studio";
            return (
              <li key={product.id}>
                {current ? (
                  <div className="s2-menu-current" aria-current="true">
                    <strong>{copy.title}</strong>
                    <span>{copy.line}</span>
                    <span>{en ? "You are here" : "Je bent hier"}</span>
                  </div>
                ) : (
                  <a href={href}>
                    <strong>{copy.title}</strong>
                    <span>{copy.line}</span>
                  </a>
                )}
              </li>
            );
          })}
        </ul>
        <button ref={closeRef} type="button" className="s2-quiet" onClick={onClose}>{en ? "Close" : "Sluiten"}</button>
      </div>
    </div>
  );
}
