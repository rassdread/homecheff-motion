"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";
import { invalidateAuthSessionCache } from "@/lib/auth-session-client";
import { postStudioAuthChannel } from "@/lib/identity/studio-session-identity-channel";
import { customerPlanLabel } from "@/lib/studio-2-customer-status";
import { useTikTokInternalAccess } from "@/components/studio-2/use-tiktok-internal-access";

type Profile = { displayName?: string; avatarUrl?: string | null };

export default function AccountPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [balance, setBalance] = useState("…");
  const [balanceKnown, setBalanceKnown] = useState(false);
  const [locale] = useLocale();
  const en = locale === "en";
  const [planRaw, setPlanRaw] = useState({ plan: "", status: "" });
  const tiktokAllowed = useTikTokInternalAccess();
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
          setBalance("");
          setBalanceKnown(false);
          return;
        }
        const body = (await response.json()) as { availableHc?: number | null };
        if (typeof body.availableHc === "number") {
          setBalance(`${body.availableHc} HC`);
          setBalanceKnown(true);
        } else {
          setBalance("");
          setBalanceKnown(false);
        }
      })
      .catch(() => {
        setBalance("");
        setBalanceKnown(false);
      });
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
  const balanceLabel = balanceKnown ? balance : (balance === "…" ? "…" : (en ? "Balance unavailable" : "Saldo niet beschikbaar"));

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
          <strong>{signedOut ? (en ? "Not signed in" : "Niet ingelogd") : name || "HomeCheff"}</strong>
          <div className="s2-muted">
            {signedOut ? (
              <Link href="/login?next=%2Fstudio%2Fapp%2Faccount">{en ? "Log in" : "Log in"}</Link>
            ) : (
              email || (en ? "Loading…" : "Gegevens laden…")
            )}
          </div>
          <div className="s2-muted">{balanceLabel}{plan ? ` · ${plan}` : ""}</div>
        </div>
      </div>

      <h2>{en ? "My account" : "Mijn account"}</h2>
      <div className="s2-stack">
        <Link className="s2-row" href="/studio/app/account/profile"><span>{en ? "Profile" : "Mijn profiel"}</span></Link>
        <Link className="s2-row" href="/studio/app/account/credits"><span>{en ? "HC and transactions" : "Mijn HC en transacties"}</span><span>{balanceLabel}</span></Link>
        <Link className="s2-row" href="/studio/app/account/subscription"><span>{en ? "Subscription" : "Mijn abonnement"}</span></Link>
        <Link className="s2-row" href="/studio/app/account/storage"><span>{en ? "Storage" : "Mijn opslag"}</span></Link>
        {tiktokAllowed ? (
          <>
            <Link className="s2-row" href="/studio/app/account/linked"><span>{en ? "Linked accounts" : "Gekoppelde accounts"}</span></Link>
            <Link className="s2-row" href="/studio/app/account/linked"><span>{en ? "TikTok — Connect account" : "TikTok — Account koppelen"}</span></Link>
          </>
        ) : null}
      </div>

      <h2>{en ? "Earn" : "Verdienen"}</h2>
      <div className="s2-stack">
        <Link className="s2-row" href="/studio/app/account/affiliate"><span>{en ? "Affiliate" : "Affiliate en verdiensten"}</span></Link>
      </div>

      <h2>{en ? "More from HomeCheff" : "Meer van HomeCheff"}</h2>
      <div className="s2-stack">
        <a className="s2-row" href="https://homecheff.eu"><span>HomeCheff</span><span className="s2-muted">{en ? "Discover local talent" : "Ontdek lokaal talent"}</span></a>
        <Link className="s2-row" href="/studio/app"><span>Studio</span><span className="s2-muted">{en ? "You are here" : "Je bent hier"}</span></Link>
        <a className="s2-row" href="https://growth.homecheff.eu/auth/sso/silent?mode=ecosystem&returnTo=%2F"><span>Growth</span><span className="s2-muted">{en ? "Grow your business" : "Laat je onderneming groeien"}</span></a>
      </div>

      <h2>{en ? "Preferences" : "Voorkeuren"}</h2>
      <div className="s2-stack">
        <Link className="s2-row" href="/studio/app/account/preferences"><span>{en ? "Language and appearance" : "Taal en weergave"}</span></Link>
      </div>

      <h2>{en ? "Support" : "Ondersteuning"}</h2>
      <div className="s2-stack">
        <Link className="s2-row" href="/help"><span>Help</span></Link>
        <a className="s2-row" href="mailto:support@homecheff.eu"><span>{en ? "Contact" : "Contact"}</span></a>
        <Link className="s2-row" href="/privacy"><span>Privacy</span></Link>
        <Link className="s2-row" href="/terms"><span>{en ? "Terms" : "Voorwaarden"}</span></Link>
        <Link className="s2-row" href="/cookies"><span>{en ? "Cookie settings" : "Cookie-instellingen"}</span></Link>
      </div>

      <h2>{en ? "Account management" : "Accountbeheer"}</h2>
      <div className="s2-stack">
        <Link className="s2-row" href="/studio/app/account/security"><span>{en ? "Security" : "Beveiliging"}</span></Link>
      </div>
      {signedOut ? (
        <div className="s2-actions">
          <Link className="s2-primary" href="/login?next=%2Fstudio%2Fapp%2Faccount">Log in</Link>
        </div>
      ) : (
        <>
          <div className="s2-actions">
            <button type="button" className="s2-quiet" onClick={() => void signOut()}>{en ? "Sign out of Studio" : "Uitloggen bij Studio"}</button>
          </div>
          <p className="s2-muted">{en ? "This signs out of Studio only." : "Dit sluit alleen de Studio-sessie."}</p>
        </>
      )}
    </main>
  );
}
