"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState, useSyncExternalStore } from "react";
import { useLocale } from "@/i18n/client";
import { getAllMotionActionPresets } from "@/lib/motion-action-presets";

type CatalogPreset = ReturnType<typeof getAllMotionActionPresets>[number];

const GLAMOUR = new Set(["red_carpet_moment", "fashion_runway", "fans_recognize_me"]);

function groupOf(preset: CatalogPreset): string {
  if (GLAMOUR.has(preset.id)) return "glamour";
  if (preset.category === "sports") return "sport";
  if (preset.category === "comedy") return "humor";
  if (preset.category === "dance") return "dance";
  if (preset.category === "adventure") return "adventure";
  return "overig";
}

const FUN = [
  { id: "sport", nl: "Sport", en: "Sport" },
  { id: "glamour", nl: "Beroemd & glamour", en: "Famous & glamour" },
  { id: "humor", nl: "Humor", en: "Humour" },
  { id: "dance", nl: "Dans & muziek", en: "Dance & music" },
  { id: "adventure", nl: "Avontuur", en: "Adventure" },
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
  const presets = useMemo(() => getAllMotionActionPresets(), []);
  const visible = presets.filter((preset) => {
    const hay = `${preset.title} ${preset.shortDescription}`.toLowerCase();
    if (query && !hay.includes(query.toLowerCase())) return false;
    if (group === "favorites") return favorites.includes(preset.id);
    if (group === "fun") return FUN.some((item) => item.id === groupOf(preset));
    if (group === "business") return false;
    return groupOf(preset) === group;
  });

  return (
    <main>
      <h1>{en ? "Experiences" : "Ervaringen"}</h1>
      <p className="s2-muted">{en ? `${presets.length} experiences` : `${presets.length} ervaringen`}</p>
      <input className="s2-field" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={en ? "Search" : "Zoeken"} aria-label={en ? "Search" : "Zoeken"} style={{ minHeight: 44, borderRadius: 12, border: "1px solid var(--line)", padding: "0 12px", background: "var(--surface)" }} />
      <div className="s2-actions">
        <Link className="s2-quiet" href="/studio/app/presets?group=fun">Fun</Link>
        <Link className="s2-quiet" href="/studio/app/presets?group=favorites">{en ? "Favourites" : "Favorieten"}</Link>
        {FUN.map((item) => (
          <Link key={item.id} className="s2-quiet" href={`/studio/app/presets?group=${item.id}`}>{en ? item.en : item.nl}</Link>
        ))}
      </div>
      {group === "business" ? <p className="s2-note">{en ? "Business experiences are not in this catalogue yet." : "Zakelijke ervaringen staan nog niet in deze catalogus."}</p> : null}
      <div className="s2-grid">
        {visible.map((preset) => (
          <article key={preset.id} className="s2-card">
            <Link href={`/studio/creative?preset=${preset.id}&group=${groupOf(preset)}`}>
              <div className="s2-cap">
                <strong>{preset.id === "red_carpet_moment" ? (en ? "Red carpet" : "Rode loper") : preset.id === "score_goal" ? (en ? "Score a goal" : "Zelf scoren") : preset.title}</strong>
                <div className="s2-muted">{preset.shortDescription}</div>
              </div>
            </Link>
            <button
              type="button"
              className="s2-quiet"
              onClick={() => {
                const next = favorites.includes(preset.id) ? favorites.filter((id) => id !== preset.id) : [...favorites, preset.id];
                window.localStorage.setItem(FAVORITES_KEY, next.join(","));
                window.dispatchEvent(new Event(FAVORITES_KEY));
              }}
            >
              {favorites.includes(preset.id) ? (en ? "Saved" : "Bewaard") : (en ? "Save" : "Bewaar")}
            </button>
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
