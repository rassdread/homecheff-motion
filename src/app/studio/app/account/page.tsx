"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";
import { invalidateAuthSessionCache } from "@/lib/auth-session-client";
import { postStudioAuthChannel } from "@/lib/identity/studio-session-identity-channel";
import { customerPlanLabel } from "@/lib/studio-2-customer-status";

type Profile = { displayName?: string; avatarUrl?: string | null };

export default function AccountPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [balance, setBalance] = useState("…");
  const [locale] = useLocale();
  const [planRaw, setPlanRaw] = useState({ plan: "", status: "" });
  const plan = planRaw.plan || planRaw.status ? customerPlanLabel(planRaw.plan, planRaw.status, locale) : "";
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    void fetch("/api/me/account", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          setSignedOut(true);
          return;
        }
        if (!response.ok) return;
        const body = (await response.json()) as { email?: string; profile?: Profile };
        setEmail(body.email ?? "");
        setName(body.profile?.displayName ?? "");
        setAvatar(body.profile?.avatarUrl ?? null);
      })
      .catch(() => undefined);
    void fetch("/api/me/hc-wallet", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          setBalance("Saldo niet beschikbaar");
          return;
        }
        const body = (await response.json()) as { availableHc?: number | null };
        setBalance(typeof body.availableHc === "number" ? `${body.availableHc} HC` : "Saldo niet beschikbaar");
      })
      .catch(() => setBalance("Saldo niet beschikbaar"));
    void fetch("/api/me/studio-account?view=summary", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as { account?: { studioPlan?: string; billingStatus?: string } };
        setPlanRaw({ plan: body.account?.studioPlan ?? "", status: body.account?.billingStatus ?? "" });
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
    postStudioAuthChannel({ type: "logout" });
    window.location.href = "/login?next=%2Fstudio%2Fapp";
  }

  const initial = (name || email || "?").slice(0, 1).toUpperCase();

  return (
    <main>
      <h1>Account</h1>
      <div className="s2-who">
        <div className="s2-avatar">
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="" />
          ) : initial}
        </div>
        <div>
          <strong>{signedOut ? "Niet ingelogd" : name || "HomeCheff-account"}</strong>
          <div className="s2-muted">
            {signedOut ? (
              <Link href="/login?next=%2Fstudio%2Fapp%2Faccount">Log in</Link>
            ) : (
              email || "Gegevens laden…"
            )}
          </div>
          <div className="s2-muted">{balance}{plan ? ` · ${plan}` : ""}</div>
        </div>
      </div>

      <h2>Mijn account</h2>
      <div className="s2-stack">
        <Link className="s2-row" href="/studio/app/account/profile"><span>Mijn profiel</span></Link>
        <Link className="s2-row" href="/studio/app/account/credits"><span>Mijn HC en transacties</span><span>{balance}</span></Link>
        <Link className="s2-row" href="/studio/app/account/subscription"><span>Mijn abonnementen</span></Link>
        <Link className="s2-row" href="/studio/app/account/storage"><span>Mijn opslag</span></Link>
      </div>

      <h2>Verdienen</h2>
      <div className="s2-stack">
        <Link className="s2-row" href="/studio/app/account/affiliate"><span>Affiliate en verdiensten</span></Link>
      </div>

      <h2>Meer van HomeCheff</h2>
      <div className="s2-stack">
        <a className="s2-row" href="https://homecheff.eu"><span>HomeCheff</span><span className="s2-muted">Ontdek lokaal talent</span></a>
        <Link className="s2-row" href="/studio/app"><span>Studio</span><span className="s2-muted">Je bent hier</span></Link>
        <a className="s2-row" href="https://growth.homecheff.eu/auth/sso/silent?mode=ecosystem&returnTo=%2F"><span>Growth</span><span className="s2-muted">Laat je onderneming groeien</span></a>
      </div>

      <h2>Voorkeuren</h2>
      <div className="s2-stack">
        <Link className="s2-row" href="/studio/app/account/preferences"><span>Taal en weergave</span></Link>
      </div>

      <h2>Ondersteuning</h2>
      <div className="s2-stack">
        <Link className="s2-row" href="/help"><span>Help</span></Link>
        <a className="s2-row" href="mailto:support@homecheff.eu"><span>Contact</span></a>
        <Link className="s2-row" href="/privacy"><span>Privacy</span></Link>
        <Link className="s2-row" href="/terms"><span>Voorwaarden</span></Link>
        <Link className="s2-row" href="/cookies"><span>Cookie-instellingen</span></Link>
      </div>

      <h2>Accountbeheer</h2>
      <div className="s2-stack">
        <Link className="s2-row" href="/studio/app/account/security"><span>Beveiliging</span></Link>
      </div>
      {signedOut ? (
        <div className="s2-actions">
          <Link className="s2-primary" href="/login?next=%2Fstudio%2Fapp%2Faccount">Log in</Link>
        </div>
      ) : (
        <>
          <div className="s2-actions">
            <button type="button" className="s2-quiet" onClick={() => void signOut()}>Uitloggen bij Studio</button>
          </div>
          <p className="s2-muted">Dit sluit alleen de Studio-sessie. Een knop om overal uit te loggen staat hier niet, omdat die centrale afmelding nog niet in deze omgeving is gecontroleerd.</p>
        </>
      )}
    </main>
  );
}
