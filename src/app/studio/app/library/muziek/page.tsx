"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { StudioMusicLibrary } from "@/components/studio-2/studio-music-library";
import { libraryTrackFromAsset } from "@/lib/studio-music-library-rights";
import { rememberSelectedMusic, selectedMusicFromLibrary } from "@/lib/studio-selected-music";

type AssetRow = {
  id: string;
  title: string;
  description: string;
  previewUrl: string | null;
  downloadUrl: string | null;
  durationSeconds: number | null;
  origin: string;
  family: string;
  favorite: boolean;
};

const TABS = [
  { id: "mine", label: "Mijn muziek" },
  { id: "uploads", label: "Eigen uploads" },
  { id: "generated", label: "Mijn gegenereerde muziek" },
  { id: "free", label: "Gratis HomeCheff-muziek" },
  { id: "public", label: "Publiek beschikbare muziek" },
  { id: "favorites", label: "Favorieten" },
  { id: "recent", label: "Recent gebruikt" },
  { id: "originals", label: "HomeCheff Originals" },
  { id: "videos", label: "Muziek uit video’s" },
  { id: "generate", label: "Muziek genereren" },
  { id: "tiktok", label: "TikTok-muziek" },
] as const;

export default function MusicLibraryPage() {
  const router = useRouter();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("mine");
  const [assets, setAssets] = useState<AssetRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/studio/library/assets?family=music&limit=80", { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error("MUSIC_LIBRARY_LOAD_FAILED");
        return response.json() as Promise<{ assets?: AssetRow[] }>;
      })
      .then((body) => {
        if (!cancelled) setAssets(body.assets ?? []);
      })
      .catch(() => {
        if (!cancelled) setError("De muziekbibliotheek kon niet worden geladen.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const tracks = useMemo(() => {
    const rows = assets ?? [];
    const visible = tab === "favorites"
      ? rows.filter((row) => row.favorite)
      : tab === "uploads"
        ? rows.filter((row) => row.origin === "uploaded")
        : tab === "generated"
          ? rows.filter((row) => row.origin === "generated")
          : tab === "mine" || tab === "recent"
            ? rows
            : [];
    return visible
      .map((row) => libraryTrackFromAsset(row))
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
  }, [assets, tab]);

  function selectTrack(id: string) {
    const asset = (assets ?? []).find((row) => row.id === id);
    if (!asset) return;
    const track = libraryTrackFromAsset(asset);
    if (!track?.previewUrl || !track.reusable) return;
    rememberSelectedMusic(selectedMusicFromLibrary({
      title: track.title,
      durationSeconds: track.durationSeconds,
      previewUrl: track.previewUrl,
      libraryAssetId: track.id,
      source: asset.origin === "generated" ? "ai_generated" : "studio_library",
    }));
    router.push("/studio/app");
  }

  async function favorite(id: string) {
    const asset = (assets ?? []).find((row) => row.id === id);
    if (!asset) return;
    const response = await fetch(`/api/studio/library/assets/${id}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ favorite: !asset.favorite }),
    });
    if (!response.ok) return;
    setAssets((current) => (current ?? []).map((row) => row.id === id ? { ...row, favorite: !row.favorite } : row));
  }

  return (
    <main>
      <h1>Muziek</h1>
      <p className="s2-muted">Beluister, vergelijk en kies muziek. Afspelen start geen nieuwe generatie.</p>
      <div className="s2-actions" role="tablist" aria-label="Muziekbronnen">
        {TABS.map((item) => (
          <button key={item.id} type="button" className={tab === item.id ? "s2-primary" : "s2-quiet"} onClick={() => setTab(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      {error ? <p>{error}</p> : null}
      {assets == null && !error ? <p>Muziek laden…</p> : null}
      {tab === "mine" || tab === "favorites" || tab === "uploads" || tab === "generated" || tab === "recent" ? (
        tracks.length ? (
          <StudioMusicLibrary
            tracks={tracks}
            onSelect={selectTrack}
            onFavorite={favorite}
          />
        ) : assets ? <p className="s2-muted">Nog geen eigen muziek in deze lijst.</p> : null
      ) : (
        <p className="s2-muted">
          {tab === "generate"
            ? "Nieuwe muziek maken start pas na een aparte bevestiging. Deze pagina genereert niets."
            : tab === "tiktok"
              ? "TikTok-muziek blijft een aparte keuze in de bestaande productiestroom."
              : "Gedeelde muziek verschijnt alleen wanneer de gebruiksrechten dat aantoonbaar toestaan. Eigen kersttracks blijven privé."}
        </p>
      )}
      <p><Link href="/studio/app/library">Terug naar de bibliotheek</Link></p>
    </main>
  );
}
