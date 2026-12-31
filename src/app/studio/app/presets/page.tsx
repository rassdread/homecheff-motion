"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState, useSyncExternalStore } from "react";
import { useLocale } from "@/i18n/client";
import { studioPresetCards } from "@/lib/studio-preset-catalog";
import { studioPresetIsComingSoon } from "@/lib/studio-preset-proposal";

const FUN = [
  { id: "sport", nl: "Sport", en: "Sport" },
  { id: "glamour", nl: "Beroemd & glamour", en: "Famous & glamour" },
  { id: "humor", nl: "Humor", en: "Humour" },
  { id: "dance", nl: "Dans & muziek", en: "Dance & music" },
  { id: "adventure", nl: "Avontuur", en: "Adventure" },
  { id: "business", nl: "Zakelijk", en: "Business" },
];

const FAVORITES_KEY = "hc-preset-favorites";

function subscribeFavorites(onStoreChange: () => void) {
  window.addEventListener(FAVORITES_KEY, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(FAVORITES_KEY, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

function readFavorites() {
  return window.localStorage.getItem(FAVORITES_KEY) ?? "";
}

function PresetLibrary() {
  const params = useSearchParams();
  const [locale] = useLocale();
  const en = locale === "en";
  const group = params.get("group") || "fun";
  const [query, setQuery] = useState(params.get("q") ?? "");
  const storedFavorites = useSyncExternalStore(subscribeFavorites, readFavorites, () => "");
  const favorites = storedFavorites ? storedFavorites.split(",").filter(Boolean) : [];
  const presets = useMemo(() => studioPresetCards(), []);
  const visible = presets.filter((preset) => {
    const hay = `${preset.title} ${preset.description}`.toLowerCase();
    if (query && !hay.includes(query.toLowerCase())) return false;
    if (group === "favorites") return favorites.includes(preset.id);
    if (group === "fun") return FUN.some((item) => item.id === preset.group && item.id !== "business");
    if (group === "all") return true;
    return preset.group === group;
  });

  return (
    <main>
      <h1>{en ? "Experiences" : "Ervaringen"}</h1>
      <p className="s2-lead s2-muted">{en ? `${presets.length} experiences. Opening a preset never starts a paid render.` : `${presets.length} ervaringen. Een preset openen start nooit een betaalde render.`}</p>
      <label className="s2-field">
        <span className="s2-muted">{en ? "Search" : "Zoeken"}</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={en ? "Search presets" : "Zoek een preset"} aria-label={en ? "Search" : "Zoeken"} />
      </label>
      <div className="s2-lib-nav" role="tablist" aria-label={en ? "Categories" : "Categorieën"}>
        <Link href="/studio/app/presets?group=fun">Fun</Link>
        <Link href="/studio/app/presets?group=favorites">{en ? "Favourites" : "Favorieten"}</Link>
        <Link href="/studio/app/presets?group=all">{en ? "All presets" : "Alle presets"}</Link>
        {FUN.map((item) => (
          <Link key={item.id} href={`/studio/app/presets?group=${item.id}`}>{en ? item.en : item.nl}</Link>
        ))}
      </div>
      <div className="s2-grid">
        {visible.map((preset) => (
          <article key={preset.id} className="s2-card s2-preset-card">
            <Link href={preset.href}>
              {preset.previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="s2-preset-thumb" src={preset.previewUrl} alt="" />
              ) : null}
              <strong>{preset.title}</strong>
              <div className="s2-muted">{preset.description}</div>
              {studioPresetIsComingSoon(preset.id) ? <div className="s2-muted">{en ? "Coming soon" : "Binnenkort beschikbaar"}</div> : <div className="s2-muted">{en ? "Orderable from chat with your photo" : "Bestelbaar vanuit de chat met jouw foto"}</div>}
            </Link>
            <div className="s2-actions">
              <button
                type="button"
                className="s2-quiet"
                aria-label={favorites.includes(preset.id) ? (en ? "Remove favourite" : "Favoriet verwijderen") : (en ? "Save favourite" : "Favoriet opslaan")}
                onClick={() => {
                  const next = favorites.includes(preset.id) ? favorites.filter((id) => id !== preset.id) : [...favorites, preset.id];
                  window.localStorage.setItem(FAVORITES_KEY, next.join(","));
                  window.dispatchEvent(new Event(FAVORITES_KEY));
                }}
              >
                {favorites.includes(preset.id) ? "♥" : "♡"}
              </button>
              <Link className="s2-quiet" href={preset.href}>{en ? "Open template" : "Open template"}</Link>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p>Laden…</p>}>
      <PresetLibrary />
    </Suspense>
  );
}
