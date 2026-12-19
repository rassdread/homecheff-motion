"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";
import { TikTokInternalGate } from "@/components/studio-2/tiktok-internal-gate";

type Account = {
  connected: boolean;
  displayName: string | null;
  username: string | null;
  avatarUrl: string | null;
  scope: string | null;
  environment: string;
  needsReconnect: boolean;
};

function LinkedAccountsInner() {
  const [locale] = useLocale();
  const en = locale === "en";
  const searchParams = useSearchParams();
  const tiktok = searchParams.get("tiktok");
  const [account, setAccount] = useState<Account | null>(null);
  const [notice, setNotice] = useState("");
  const [configured, setConfigured] = useState(false);
  const queryNotice = tiktok === "connected"
    ? (en ? "TikTok is connected." : "TikTok is gekoppeld.")
    : tiktok === "denied"
      ? (en ? "TikTok permission was declined." : "TikTok-toestemming is geweigerd.")
      : tiktok === "invalid_state"
        ? (en ? "The TikTok connection could not be verified." : "De TikTok-koppeling kon niet worden gecontroleerd.")
        : "";

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/studio/tiktok/account", { cache: "no-store" }).then(async (response) => {
      if (cancelled) return;
      if (response.status === 401) {
        setNotice(en ? "Log in to connect TikTok." : "Log in om TikTok te koppelen.");
        return;
      }
      const body = (await response.json()) as { account?: Account; config?: { configured?: boolean } };
      if (cancelled) return;
      setAccount(body.account ?? null);
      setConfigured(body.config?.configured === true);
    });
    return () => {
      cancelled = true;
    };
  }, [en]);

  async function disconnect() {
    await fetch("/api/studio/tiktok/account", { method: "DELETE" });
    setNotice(en ? "TikTok is disconnected." : "TikTok is ontkoppeld.");
    const response = await fetch("/api/studio/tiktok/account", { cache: "no-store" });
    if (!response.ok) return;
    const body = (await response.json()) as { account?: Account; config?: { configured?: boolean } };
    setAccount(body.account ?? null);
    setConfigured(body.config?.configured === true);
  }

  return (
    <main>
      <p><Link href="/studio/app/account">{en ? "Back to account" : "Terug naar account"}</Link></p>
      <h1>{en ? "Linked accounts" : "Gekoppelde accounts"}</h1>
      <p className="s2-muted">{en ? "Studio works without TikTok. Connecting TikTok is optional." : "Studio werkt zonder TikTok. Een TikTok-koppeling is optioneel."}</p>
      {notice || queryNotice ? <p>{notice || queryNotice}</p> : null}
      <section className="s2-stack">
        <h2>TikTok</h2>
        {!configured ? <p>{en ? "TikTok is not configured on this server yet." : "TikTok is op deze server nog niet geconfigureerd."}</p> : null}
        {account?.connected ? (
          <div className="s2-who">
            <div className="s2-avatar">
              {account.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={account.avatarUrl} alt="" />
              ) : (account.displayName || "T").slice(0, 1)}
            </div>
            <div>
              <strong>{account.displayName || "TikTok"}</strong>
              <div className="s2-muted">{account.username ? `@${account.username}` : (en ? "Username is not available with the current permission." : "Gebruikersnaam is niet beschikbaar met de huidige toestemming.")}</div>
              <div className="s2-muted">{en ? "Connection status" : "Verbindingsstatus"}: {account.needsReconnect ? (en ? "Reconnect needed" : "Opnieuw verbinden nodig") : (en ? "Connected" : "Verbonden")} · {account.environment}</div>
              <div className="s2-muted">{account.scope}</div>
            </div>
          </div>
        ) : (
          <p>{en ? "No TikTok account is connected." : "Er is geen TikTok-account gekoppeld."}</p>
        )}
        <div className="s2-actions">
          <a className="s2-primary" href="/api/auth/tiktok/start?returnTo=%2Fstudio%2Fapp%2Faccount%2Flinked">{account?.connected ? (en ? "Reconnect" : "Opnieuw verbinden") : (en ? "TikTok — Connect account" : "TikTok — Account koppelen")}</a>
          {account?.connected ? <Link className="s2-quiet" href="/studio/app/tiktok/music">{en ? "Open trending music" : "Trending muziek openen"}</Link> : null}
          {account?.connected ? <button type="button" className="s2-quiet" onClick={() => void disconnect()}>{en ? "Disconnect account" : "Account ontkoppelen"}</button> : null}
        </div>
      </section>
    </main>
  );
}

export default function LinkedAccountsPage() {
  const [locale] = useLocale();
  return (
    <TikTokInternalGate en={locale === "en"}>
      <Suspense fallback={<main><p>Laden…</p></main>}>
        <LinkedAccountsInner />
      </Suspense>
    </TikTokInternalGate>
  );
}
