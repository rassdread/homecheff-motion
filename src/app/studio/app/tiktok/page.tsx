"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";
import { TikTokInternalGate } from "@/components/studio-2/tiktok-internal-gate";

function TikTokSandboxInner() {
  const [locale] = useLocale();
  const en = locale === "en";
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch("/api/studio/tiktok/sandbox-test", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 404) {
          setError(en ? "This owner test is only available on the local Studio host." : "Deze eigenaarstest is alleen beschikbaar op de lokale Studio-host.");
          return;
        }
        const body = (await response.json()) as Record<string, unknown>;
        setResult(body);
      })
      .catch(() => setError(en ? "The sandbox test could not be loaded." : "De sandboxtest kon niet worden geladen."));
  }, [en]);

  return (
    <main>
      <p><Link href="/studio/app">{en ? "Back to Studio" : "Terug naar Studio"}</Link></p>
      <h1>{en ? "TikTok sandbox test" : "TikTok-sandboxtest"}</h1>
      <p className="s2-muted">{en ? "This page shows real sandbox API results. Secrets are never displayed." : "Deze pagina toont echte sandbox-API-resultaten. Geheimen worden nooit getoond."}</p>
      {error ? <p>{error}</p> : null}
      {result ? (
        <pre style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify(result, null, 2)}</pre>
      ) : <p>{en ? "Loading…" : "Laden…"}</p>}
      <div className="s2-actions">
        <Link className="s2-quiet" href="/studio/app/account/linked">{en ? "Linked accounts" : "Gekoppelde accounts"}</Link>
        <Link className="s2-quiet" href="/studio/app/tiktok/music">{en ? "Trending music" : "Trending muziek"}</Link>
        <Link className="s2-quiet" href="/studio/app/tiktok/export">{en ? "TikTok export" : "TikTok-export"}</Link>
        <Link className="s2-quiet" href="/studio/app/tiktok/demo">{en ? "Review demo script" : "Review-demosscript"}</Link>
      </div>
    </main>
  );
}

export default function TikTokSandboxPage() {
  const [locale] = useLocale();
  return (
    <TikTokInternalGate en={locale === "en"}>
      <TikTokSandboxInner />
    </TikTokInternalGate>
  );
}
