"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState, useSyncExternalStore } from "react";
import { useLocale } from "@/i18n/client";
import { studioPresetCards } from "@/lib/studio-preset-catalog";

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
  const [previewId, setPreviewId] = useState<string | null>(null);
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
      <p className="s2-muted">{en ? `${presets.length} experiences. Opening a preset never starts a paid render.` : `${presets.length} ervaringen. Een preset openen start nooit een betaalde render.`}</p>
      <input className="s2-field" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={en ? "Search" : "Zoeken"} aria-label={en ? "Search" : "Zoeken"} style={{ minHeight: 44, borderRadius: 12, border: "1px solid var(--line)", padding: "0 12px", background: "var(--surface)" }} />
      <div className="s2-preset-strip" role="tablist" aria-label={en ? "Categories" : "Categorieën"}>
        <Link className="s2-quiet" href="/studio/app/presets?group=fun">Fun</Link>
        <Link className="s2-quiet" href="/studio/app/presets?group=favorites">{en ? "Favourites" : "Favorieten"}</Link>
        <Link className="s2-quiet" href="/studio/app/presets?group=all">{en ? "All presets" : "Alle presets"}</Link>
        {FUN.map((item) => (
          <Link key={item.id} className="s2-quiet" href={`/studio/app/presets?group=${item.id}`}>{en ? item.en : item.nl}</Link>
        ))}
      </div>
      <div className="s2-grid">
        {visible.map((preset) => (
          <article key={preset.id} className="s2-card s2-preset-card" aria-current={previewId === preset.id ? "true" : undefined}>
            <Link href={preset.href}>
              {preset.previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preset.previewUrl} alt="" style={{ width: "100%", height: 88, objectFit: "cover", borderRadius: 12, marginBottom: 8 }} />
              ) : null}
              <div className="s2-cap">
                <strong>{preset.title}</strong>
                <div className="s2-muted">{preset.description}</div>
                <div className="s2-muted">{en ? "Needed" : "Nodig"}: {preset.requiredUploads.join(", ") || (en ? "none" : "geen")}</div>
              </div>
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
              <button type="button" className="s2-quiet" onClick={() => setPreviewId(preset.id)}>{en ? "Preview" : "Voorbeeld"}</button>
            </div>
            {previewId === preset.id ? <p className="s2-note">{en ? "This preview only shows the template. No paid production starts." : "Dit voorbeeld toont alleen de template. Er start geen betaalde productie."}</p> : null}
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
