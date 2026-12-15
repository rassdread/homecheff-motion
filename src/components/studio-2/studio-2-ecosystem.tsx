"use client";

import { useEffect, useState } from "react";
import {
  BECOME_AFFILIATE_HREF,
  CENTRAL_AFFILIATE_DASHBOARD_HREF,
} from "@/lib/affiliate/studio-ecosystem-nav";
import {
  ECOSYSTEM_PANEL_HEADING,
  ECOSYSTEM_PRODUCTS,
  ecosystemProductHref,
} from "@/lib/ecosystem-navigation/contract";

type Props = { open: boolean; onClose: () => void };

export function Studio2Ecosystem({ open, onClose }: Props) {
  const [affiliateHref, setAffiliateHref] = useState(BECOME_AFFILIATE_HREF);
  const [affiliateLabel, setAffiliateLabel] = useState("Affiliate");

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void fetch("/api/me/affiliate/self", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as { dashboardAccess?: boolean } | null;
        if (cancelled || !body || typeof body.dashboardAccess !== "boolean") return;
        if (body.dashboardAccess) {
          setAffiliateHref(CENTRAL_AFFILIATE_DASHBOARD_HREF);
          setAffiliateLabel("Affiliate-dashboard");
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="s2-sheet-back" role="presentation" onClick={onClose}>
      <div
        className="s2-sheet"
        role="dialog"
        aria-label={ECOSYSTEM_PANEL_HEADING}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="s2-handle" />
        <h2>{ECOSYSTEM_PANEL_HEADING}</h2>
        <p className="s2-muted">Studio is nu actief.</p>
        <ul className="s2-menu">
          {ECOSYSTEM_PRODUCTS.map((product) => {
            const href = product.id === "affiliate" ? affiliateHref : ecosystemProductHref(product, "sidebar");
            const current = product.id === "studio";
            return (
              <li key={product.id}>
                {current ? (
                  <div className="s2-menu-current">Studio · je bent hier</div>
                ) : (
                  <a href={href}>
                    <strong>{product.id === "affiliate" ? affiliateLabel : product.compactName}</strong>
                    <span>{product.benefit}</span>
                  </a>
                )}
              </li>
            );
          })}
        </ul>
        <button type="button" className="s2-quiet" onClick={onClose}>Sluiten</button>
      </div>
    </div>
  );
}
