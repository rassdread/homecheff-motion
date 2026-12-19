"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useLocale } from "@/i18n/client";
import {
  TIKTOK_CML_GENRES,
  TIKTOK_COUNTRIES,
  TIKTOK_DATE_RANGES,
  countryLabel,
  genreLabel,
  genresMatchingQuery,
} from "@/lib/tiktok/genres";
import { filterTracksByQuery, filterTracksByStyle, formatRankChange, formatTrackDuration, mergeUniqueTracks } from "@/lib/tiktok/music-search";
import { activeTikTokSeasons, christmasChipVisible } from "@/lib/tiktok/seasons";
import { recommendTikTokTracks, readTikTokMusicIntent } from "@/lib/tiktok/music-intent";
import { rememberSelectedMusic, selectedMusicFromTikTok } from "@/lib/studio-selected-music";
import type { TikTokTrendingTrack } from "@/lib/tiktok/cml";

type Track = TikTokTrendingTrack;

let clientClock: Date | null = null;
function subscribeClock() {
  return () => undefined;
}
function readClientClock() {
  if (!clientClock) clientClock = new Date();
  return clientClock;
}

type ProjectOption = {
  id: string;
  title: string;
  durationSeconds: number | null;
  spoken: string;
};

type CatalogResponse = {
  ok?: boolean;
  tracks?: Track[];
  errorCode?: string;
  countryCode?: string;
  genre?: string;
  dateRange?: string;
  view?: string;
  search?: string;
  searchedGenres?: string[];
  composedInternational?: boolean;
  sourceCountries?: string[];
};

const DEFAULT_FILTERS = {
  country: "NL",
  genre: "ALL",
  dateRange: "7DAY",
  view: "list",
};

async function fetchCatalog(params: Record<string, string>): Promise<CatalogResponse> {
  const query = new URLSearchParams(params);
  const response = await fetch(`/api/studio/tiktok/trending?${query.toString()}`, { cache: "no-store" });
  const body = (await response.json()) as CatalogResponse;
  if (!response.ok || !body.ok) throw new Error(body.errorCode || "trending_unavailable");
  return body;
}

export function TikTokMusicLibrary() {
  const [locale] = useLocale();
  const en = locale === "en";
  const language = en ? "en" : "nl";
  const [country, setCountry] = useState(DEFAULT_FILTERS.country);
  const [genre, setGenre] = useState(DEFAULT_FILTERS.genre);
  const [dateRange, setDateRange] = useState(DEFAULT_FILTERS.dateRange);
  const [view, setView] = useState(DEFAULT_FILTERS.view);
  const [search, setSearch] = useState("");
  const [genreQuery, setGenreQuery] = useState("");
  const [chip, setChip] = useState("trending");
  const [catalog, setCatalog] = useState<Track[]>([]);
  const [catalogLabel, setCatalogLabel] = useState("");
  const [applied, setApplied] = useState({ country: "NL", genre: "ALL", dateRange: "7DAY", view: "list", search: "" });
  const [loadedKey, setLoadedKey] = useState("");
  const [error, setError] = useState("");
  const [choice, setChoice] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoriteTracks, setFavoriteTracks] = useState<Track[]>([]);
  const [showFavorites, setShowFavorites] = useState(false);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [projectId, setProjectId] = useState("default");
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [paused, setPaused] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestSeq = useRef(0);
  const now = useSyncExternalStore(subscribeClock, readClientClock, () => null);
  const christmasVisible = now ? christmasChipVisible(now) : false;
  const seasons = now ? activeTikTokSeasons({ now, countryCode: country, language }).filter((season) => season.id !== "christmas") : [];
  const selectedProject = projects.find((item) => item.id === projectId) ?? null;
  const visibleGenres = genresMatchingQuery(genreQuery);
  const requestKey = [chip, country, genre, dateRange, view, selectedProject?.durationSeconds ?? ""].join("|");
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    void fetch("/api/studio/tiktok/favorites", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as { favorites?: string[]; tracks?: Track[] };
        setFavorites(Array.isArray(body.favorites) ? body.favorites : []);
        setFavoriteTracks(Array.isArray(body.tracks) ? body.tracks : []);
      })
      .catch(() => undefined);
    void fetch("/api/studio/creative-production", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as { projects?: Array<{ id: string; title?: string | null; durationSeconds?: number | null; spoken?: string }> };
        const next = (body.projects ?? []).map((item) => ({
          id: item.id,
          title: item.title || item.id,
          durationSeconds: item.durationSeconds ?? null,
          spoken: item.spoken ?? "",
        }));
        setProjects(next);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const seq = requestSeq.current + 1;
    requestSeq.current = seq;
    const params: Record<string, string> = {
      country_code: country,
      genre,
      date_range: dateRange,
      view,
    };
    if (view === "fit" && selectedProject?.durationSeconds) {
      params.video_duration = String(selectedProject.durationSeconds);
    }
    const handle = window.setTimeout(() => {
      const load = chip === "christmas"
        ? Promise.all([
            fetchCatalog({ country_code: "NL", genre: "HOLIDAY_MUSIC", date_range: dateRange, view: "list" }),
            fetchCatalog({ country_code: "NL", genre: "ALL", date_range: dateRange, view: "list", search: "christmas" }),
          ]).then(([holiday, searched]) => {
            const extra = (searched.tracks ?? []).filter((track) => filterTracksByStyle([track], "christmas").length > 0 || filterTracksByStyle([track], "reggae").length > 0);
            const tracks = mergeUniqueTracks(holiday.tracks ?? [], extra);
            return {
              ...holiday,
              tracks,
              searchedGenres: searched.searchedGenres,
              label: en
                ? `Searching the fetched TikTok catalog: Netherlands · holiday music and matching Christmas tracks (${tracks.length})`
                : `Zoeken in de opgehaalde TikTok-catalogus: Nederland · feestdagmuziek en passende kerstnummers (${tracks.length})`,
            };
          })
        : chip === "comedy"
          ? Promise.all([
              fetchCatalog({ country_code: country, genre: "ALL", date_range: dateRange, view: "list", search: "comedy" }),
              fetchCatalog({ country_code: country, genre: "ALL", date_range: dateRange, view: "list", search: "funny" }),
            ]).then(([comedy, funny]) => {
              const tracks = mergeUniqueTracks(comedy.tracks ?? [], funny.tracks ?? []).filter((track) => filterTracksByStyle([track], "comedy").length > 0);
              return {
                ...comedy,
                tracks,
                searchedGenres: [...new Set([...(comedy.searchedGenres ?? []), ...(funny.searchedGenres ?? [])])],
                label: en
                  ? `Searching the fetched TikTok catalog: comedy and funny tracks across available genre lists (${tracks.length})`
                  : `Zoeken in de opgehaalde TikTok-catalogus: comedy- en grappige nummers over beschikbare genrelijsten (${tracks.length})`,
              };
            })
        : chip === "favorites"
          ? Promise.all([
              fetchCatalog({ country_code: country, genre: "ALL", date_range: dateRange, view: "list" }),
              fetchCatalog({ country_code: country, genre: "HOLIDAY_MUSIC", date_range: dateRange, view: "list" }),
            ]).then(([all, holiday]) => {
              const tracks = mergeUniqueTracks(all.tracks ?? [], holiday.tracks ?? []);
              return {
                ...all,
                tracks,
                label: en
                  ? `Favorites from the fetched TikTok catalog (${tracks.length} tracks loaded)`
                  : `Favorieten uit de opgehaalde TikTok-catalogus (${tracks.length} nummers geladen)`,
              };
            })
        : fetchCatalog(params).then((body) => ({
            ...body,
            label: body.composedInternational
              ? (en
                ? `Composed international selection from supported country lists (${(body.sourceCountries ?? []).join(", ") || "none"}) · ${body.genre || genre} · ${(body.tracks ?? []).length} tracks`
                : `Samengestelde internationale selectie uit ondersteunde landenlijsten (${(body.sourceCountries ?? []).join(", ") || "geen"}) · ${body.genre || genre} · ${(body.tracks ?? []).length} ${(body.tracks ?? []).length === 1 ? "nummer" : "nummers"}`)
              : en
                ? `Searching the fetched TikTok catalog: ${body.countryCode || country} · ${body.genre || genre}${body.searchedGenres?.length ? ` · genres ${body.searchedGenres.join(", ")}` : ""} · ${(body.tracks ?? []).length} tracks`
                : `Zoeken in de opgehaalde TikTok-catalogus: ${body.countryCode || country} · ${body.genre || genre}${body.searchedGenres?.length ? ` · genres ${body.searchedGenres.join(", ")}` : ""} · ${(body.tracks ?? []).length} ${(body.tracks ?? []).length === 1 ? "nummer" : "nummers"}`,
          }));
      void load
        .then((body) => {
          if (requestSeq.current !== seq) return;
          setCatalog(body.tracks ?? []);
          setCatalogLabel(body.label);
          setApplied({
            country: body.countryCode || country,
            genre: body.genre || genre,
            dateRange: body.dateRange || dateRange,
            view: body.view || view,
            search: "",
          });
          setError("");
        })
        .catch(() => {
          if (requestSeq.current !== seq) return;
          setCatalog([]);
          setCatalogLabel("");
          setError(en ? "Current TikTok trends are unavailable." : "Actuele TikTok-trends zijn niet beschikbaar.");
        })
        .finally(() => {
          if (requestSeq.current === seq) setLoadedKey(requestKey);
        });
    }, 0);
    return () => {
      window.clearTimeout(handle);
    };
  }, [chip, country, genre, dateRange, view, en, selectedProject?.durationSeconds, requestKey]);

  useEffect(() => {
    void fetch(`/api/studio/tiktok/choice?projectId=${encodeURIComponent(projectId)}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as { choice?: { songClipId?: string } | null };
        setChoice(body.choice?.songClipId ?? null);
      })
      .catch(() => undefined);
  }, [projectId]);

  const tracks = useMemo(() => {
    let next = catalog;
    if (chip === "comedy") next = filterTracksByStyle(next, "comedy");
    if (search.trim()) next = filterTracksByQuery(next, search);
    if (chip === "romantic") next = next.filter((track) => filterTracksByStyle([track], "romantic").length > 0 || track.genres.includes("R&B/SOUL") || track.genres.includes("SOUL"));
    if (showFavorites || chip === "favorites") {
      const fromCatalog = next.filter((track) => favorites.includes(track.commercialMusicId));
      next = mergeUniqueTracks(fromCatalog, favoriteTracks.filter((track) => favorites.includes(track.commercialMusicId)));
    }
    if (view === "fit" && selectedProject) {
      const intent = readTikTokMusicIntent(`${selectedProject.title} ${selectedProject.spoken}`.trim() || "trending");
      const recommended = recommendTikTokTracks({
        tracks: next,
        intent: { ...intent, wantsTrending: true, countryCode: country, genre, dateRange: dateRange as "1DAY" | "7DAY" | "30DAY" | "90DAY" },
        videoDurationSec: selectedProject.durationSeconds,
        limit: 12,
      });
      if (recommended.length > 0) return recommended;
    }
    return next;
  }, [catalog, chip, search, showFavorites, favorites, favoriteTracks, view, selectedProject, country, genre, dateRange]);

  function musicFromTrack(track: Track) {
    const clip = track.trendingSongClip ?? track.fullDurationSongClip;
    if (!clip) return null;
    return selectedMusicFromTikTok({
      title: track.title,
      artist: track.artist,
      durationSeconds: track.duration,
      clipDurationSeconds: clip.duration ?? track.duration,
      thumbnailUrl: track.thumbnailUrl,
      previewUrl: clip.previewUrl || track.previewUrl,
      commercialMusicId: track.commercialMusicId,
      songClipId: clip.songClipId,
      clipKind: track.trendingSongClip ? "trending" : "full",
      rankPosition: track.rankPosition,
      countryCode: country,
      genre: track.genres[0] ?? genre,
      dateRange,
    });
  }

  async function selectTrack(track: Track) {
    const clip = track.trendingSongClip ?? track.fullDurationSongClip;
    if (!clip) return;
    await fetch("/api/studio/tiktok/choice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId,
        choice: {
          commercialMusicId: track.commercialMusicId,
          title: track.title,
          artist: track.artist,
          songClipId: clip.songClipId,
          clipKind: track.trendingSongClip ? "trending" : "full",
          previewUrl: clip.previewUrl || track.previewUrl,
          previousMusicLabel: "existing-project-music",
          selectedAt: new Date().toISOString(),
        },
      }),
    });
    const music = musicFromTrack(track);
    if (music) rememberSelectedMusic(music);
    setChoice(clip.songClipId);
  }

  async function makeVideoOnTrack(track: Track) {
    await selectTrack(track);
    window.location.assign("/studio/app");
  }

  async function applyOnExistingProject(track: Track) {
    await selectTrack(track);
    window.location.assign(projectId && projectId !== "default" ? `/studio/app/projects/${projectId}` : "/studio/app/projects");
  }

  async function toggleFavorite(track: Track) {
    const response = await fetch("/api/studio/tiktok/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toggleId: track.commercialMusicId, track }),
    });
    if (!response.ok) return;
    const body = (await response.json()) as { favorites?: string[]; tracks?: Track[] };
    setFavorites(Array.isArray(body.favorites) ? body.favorites : []);
    setFavoriteTracks(Array.isArray(body.tracks) ? body.tracks : []);
  }

  async function restore() {
    await fetch("/api/studio/tiktok/choice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId, choice: null }),
    });
    setChoice(null);
  }

  function playTrack(track: Track) {
    const preview = track.trendingSongClip?.previewUrl || track.previewUrl;
    const clipId = track.trendingSongClip?.songClipId || track.fullDurationSongClip?.songClipId;
    const audio = audioRef.current;
    if (!preview || !clipId || !audio) return;
    if (playingId === clipId) {
      if (audio.paused) void audio.play();
      else audio.pause();
      return;
    }
    audio.pause();
    audio.src = preview;
    audio.volume = volume;
    setPlayingId(clipId);
    setCurrentTime(0);
    void audio.play().catch(() => undefined);
  }

  function clearFilters() {
    setCountry(DEFAULT_FILTERS.country);
    setGenre(DEFAULT_FILTERS.genre);
    setDateRange(DEFAULT_FILTERS.dateRange);
    setView(DEFAULT_FILTERS.view);
    setSearch("");
    setShowFavorites(false);
    setGenreQuery("");
    setChip("trending");
  }

  function applyChip(next: string) {
    setChip(next);
    setShowFavorites(next === "favorites");
    setView("list");
    if (next === "trending") {
      setCountry("NL");
      setGenre("ALL");
    } else if (next === "nl") {
      setCountry("NL");
      setGenre("ALL");
    } else if (next === "christmas") {
      setCountry("NL");
      setGenre("HOLIDAY_MUSIC");
    } else if (next === "comedy") {
      setCountry("NL");
      setGenre("ALL");
    } else if (next === "reggae") {
      setCountry("NL");
      setGenre("REGGAE");
    } else if (next === "cinematic") {
      setCountry("NL");
      setGenre("SOUNDTRACK");
    } else if (next === "dance") {
      setCountry("NL");
      setGenre("DANCE_POP");
    } else if (next === "romantic") {
      setCountry("NL");
      setGenre("R&B/SOUL");
    } else if (next === "favorites") {
      setCountry("NL");
      setGenre("ALL");
    }
  }

  const periodLabel = TIKTOK_DATE_RANGES.find((item) => item.id === applied.dateRange)?.[language] ?? applied.dateRange;
  const viewLabel = applied.view === "risers"
    ? (en ? "Fastest risers" : "Snelste stijgers")
    : applied.view === "fit"
      ? (en ? "Fits this video" : "Past bij mijn video")
      : periodLabel;
  const resultLabel = `${countryLabel(applied.country, language)} · ${genreLabel(applied.genre, language)} · ${viewLabel}`;

  return (
    <main className="s2-tiktok-music">
      <p><Link href="/studio/app">{en ? "Back to Studio" : "Terug naar Studio"}</Link></p>
      <h1>{en ? "Trending on TikTok" : "Trending op TikTok"}</h1>
      <p className="s2-muted">{en ? "These tracks come from TikTok's Commercial Music Library. Search looks through the fetched trending lists, not a full TikTok catalog. Commercial TikTok music is not baked into downloadable MP4 files." : "Deze nummers komen uit de Commercial Music Library van TikTok. Zoeken gebeurt in de opgehaalde trendinglijsten, niet in een volledige TikTok-catalogus. Commerciële TikTok-muziek wordt niet in downloadbare MP4-bestanden opgenomen."}</p>

      <div className="s2-actions" style={{ flexWrap: "wrap" }}>
        {[
          { id: "trending", label: "🔥 Trending" },
          { id: "nl", label: "🇳🇱 Nederland" },
          ...(christmasVisible ? [{ id: "christmas", label: en ? "🎄 Christmas" : "🎄 Kerst" }] : []),
          { id: "comedy", label: "😂 Comedy" },
          { id: "reggae", label: "🌴 Reggae" },
          { id: "cinematic", label: en ? "🎬 Cinematic" : "🎬 Cinematisch" },
          { id: "dance", label: "💃 Dance" },
          { id: "romantic", label: en ? "❤️ Romantic" : "❤️ Romantisch" },
          { id: "favorites", label: en ? "⭐ Favorites" : "⭐ Favorieten" },
        ].map((item) => (
          <button key={item.id} type="button" className={chip === item.id ? "s2-primary" : "s2-quiet"} onClick={() => applyChip(item.id)}>{item.label}</button>
        ))}
      </div>

      <label className="s2-field">
        <span>{en ? "Search" : "Zoeken"}</span>
        <div className="s2-actions">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={en ? "Search by title, artist or style..." : "Zoek op nummer, artiest of muziekstijl..."}
            style={{ flex: 1, minWidth: 180 }}
          />
          {search ? <button type="button" className="s2-quiet" onClick={() => setSearch("")}>{en ? "Clear" : "Wissen"}</button> : null}
        </div>
      </label>
      <p className="s2-muted">{catalogLabel || (en ? "Search looks only inside the catalog fetched for the current filter." : "Zoeken gebeurt alleen in de catalogus die voor het huidige filter is opgehaald.")}</p>

      <div className="s2-actions">
        <Link className="s2-quiet" href="/studio/app/library/audio">{en ? "Music library" : "Muziekbibliotheek"}</Link>
        {TIKTOK_DATE_RANGES.map((item) => (
          <button key={item.id} type="button" className={dateRange === item.id && view === "list" ? "s2-primary" : "s2-quiet"} onClick={() => { setDateRange(item.id); setView("list"); }}>
            {en ? item.en : item.nl}
          </button>
        ))}
        <button type="button" className={view === "risers" ? "s2-primary" : "s2-quiet"} onClick={() => setView("risers")}>{en ? "Fastest risers" : "Snelste stijgers"}</button>
        <button type="button" className={country === "NL" ? "s2-primary" : "s2-quiet"} onClick={() => { setCountry("NL"); setView("list"); }}>{en ? "Popular in the Netherlands" : "Populair in Nederland"}</button>
        <button type="button" className={country === "ALL" ? "s2-primary" : "s2-quiet"} onClick={() => { setCountry("ALL"); setView("list"); }}>{en ? "International" : "Internationaal"}</button>
        <button type="button" className={view === "fit" ? "s2-primary" : "s2-quiet"} onClick={() => setView("fit")}>{en ? "Fits this video" : "Past bij mijn video"}</button>
        {seasons.map((season) => (
          <button key={season.id} type="button" className={genre === (season.apiGenre || "ALL") && search === (season.searchTerms[0] || "") ? "s2-primary" : "s2-quiet"} onClick={() => { setGenre(season.apiGenre || "ALL"); setSearch(season.searchTerms[0] || ""); }}>
            {season.chip} {en ? season.en : season.nl}
          </button>
        ))}
        <button type="button" className="s2-quiet" onClick={clearFilters}>{en ? "Clear filters" : "Filters wissen"}</button>
      </div>

      <div className="s2-tiktok-filters">
        <label className="s2-field">
          <span>{en ? "Country" : "Land"}</span>
          <select value={country} onChange={(event) => setCountry(event.target.value)}>
            {TIKTOK_COUNTRIES.map((item) => <option key={item.id} value={item.id}>{en ? item.en : item.nl}</option>)}
          </select>
        </label>
        <label className="s2-field">
          <span>{en ? "Genre" : "Genre"}</span>
          <input value={genreQuery} onChange={(event) => setGenreQuery(event.target.value)} placeholder={en ? "Search genres" : "Zoek genres"} />
          <select value={genre} onChange={(event) => setGenre(event.target.value)}>
            {(visibleGenres.includes(genre as typeof TIKTOK_CML_GENRES[number]) ? visibleGenres : [genre, ...visibleGenres]).map((id) => (
              <option key={id} value={id}>{genreLabel(id, language)}</option>
            ))}
          </select>
        </label>
      </div>

      {view === "fit" ? (
        <label className="s2-field">
          <span>{en ? "Project" : "Project"}</span>
          <select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
            <option value="default">{en ? "Choose a project" : "Kies een project"}</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
          </select>
          <span className="s2-muted">{selectedProject
            ? (en ? `Recommendations use this project's title, spoken text and duration.` : `Aanbevelingen gebruiken de titel, gesproken tekst en duur van dit project.`)
            : (en ? "Select a project to get recommendations that fit the video." : "Kies een project voor aanbevelingen die bij de video passen.")}</span>
        </label>
      ) : (
        <label className="s2-field">
          <span>{en ? "Save selection to project" : "Selectie bewaren bij project"}</span>
          <select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
            <option value="default">{en ? "Current Studio session" : "Huidige Studio-sessie"}</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
          </select>
        </label>
      )}

      <p className="s2-muted">{resultLabel} · {loading ? (en ? "Loading…" : "Laden…") : `${tracks.length} ${en ? (tracks.length === 1 ? "track" : "tracks") : (tracks.length === 1 ? "nummer" : "nummers")}`}</p>
      {applied.country === "ALL" && !loading && !error ? (
        <p>{en
          ? "This is a composed international selection from separately supported country lists, not a single TikTok worldwide chart."
          : "Dit is een samengestelde internationale selectie uit afzonderlijk ondersteunde landenlijsten, geen enkele wereldwijde TikTok-hitlijst."}</p>
      ) : null}
      {applied.country === "ALL" && !loading && tracks.length === 0 && !error ? (
        <p>{en ? "TikTok returned no tracks for the international list or the supported country lists. Choose a country to see measured trends." : "TikTok gaf geen nummers terug voor de internationale lijst of de ondersteunde landenlijsten. Kies een land om gemeten trends te zien."}</p>
      ) : null}
      {error ? <p>{error}. {en ? "You can still use the existing music library, uploads, AI music, earlier project music, or mute music." : "Je kunt nog steeds de bestaande muziekbibliotheek, uploads, AI-muziek, muziek uit eerdere projecten of muziek uitschakelen gebruiken."}</p> : null}
      {choice ? <p>{en ? "A TikTok track is selected for Direct Post. You can restore the previous music." : "Er is een TikTok-nummer gekozen voor Direct Post. Je kunt de vorige muziek terugzetten."} <button type="button" className="s2-quiet" onClick={() => void restore()}>{en ? "Restore previous music" : "Vorige muziek terugzetten"}</button></p> : (
        <p><button type="button" className="s2-quiet" onClick={() => void restore()}>{en ? "Restore previous music" : "Vorige muziek terugzetten"}</button></p>
      )}
      <div className="s2-tiktok-player" hidden={!playingId}>
        <strong>{en ? "Now playing" : "Nu te horen"}</strong>
        <audio
          ref={audioRef}
          controls
          onPlay={() => setPaused(false)}
          onPause={() => setPaused(true)}
          onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
          onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
          onEnded={() => { setPlayingId(null); setPaused(true); }}
        />
        <label>{en ? "Seek" : "Doorspoelen"}
          <input type="range" min={0} max={duration || 0} step={0.1} value={currentTime} onChange={(event) => {
            const next = Number(event.target.value);
            if (audioRef.current) audioRef.current.currentTime = next;
            setCurrentTime(next);
          }} />
        </label>
        <label>{en ? "Volume" : "Volume"}
          <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(event) => {
            const next = Number(event.target.value);
            setVolume(next);
            if (audioRef.current) audioRef.current.volume = next;
          }} />
        </label>
        <span className="s2-muted">{paused ? (en ? "Paused" : "Gepauzeerd") : (en ? "Playing" : "Speelt")}</span>
      </div>
      {!loading && tracks.length === 0 && !error && applied.country !== "ALL" ? <p className="s2-muted">{en ? "No tracks match the current filters." : "Geen nummers voldoen aan de huidige filters."}</p> : null}

      <div className="s2-stack">
        {tracks.map((track) => {
          const preview = track.trendingSongClip?.previewUrl || track.previewUrl;
          const clipId = track.trendingSongClip?.songClipId || track.fullDurationSongClip?.songClipId;
          const selected = choice === clipId;
          const playing = playingId === clipId;
          const period = track.rankChangeDays ? (en ? `${track.rankChangeDays} days` : `${track.rankChangeDays} dagen`) : periodLabel;
          const movement = formatRankChange(track.rankChange, track.isNewEntry, language, period);
          const reason = "reason" in track ? String((track as Track & { reason?: string }).reason || "") : "";
          return (
            <article key={track.commercialMusicId || `${track.rankPosition}-${track.title}`} className={`s2-row s2-tiktok-track${selected ? " is-selected" : ""}${playing ? " is-playing" : ""}`}>
              {track.thumbnailUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={track.thumbnailUrl} alt="" width={56} height={56} />
              ) : null}
              <div style={{ flex: 1 }}>
                <strong>{track.rankPosition}. {track.title}</strong>
                <div className="s2-muted">{track.artist} · {track.genres.map((item) => genreLabel(item, language)).join(", ") || "—"} · {formatTrackDuration(track.duration, track.trendingSongClip?.duration, language)}</div>
                {movement ? <div className="s2-muted">{movement}</div> : null}
                {reason ? <div className="s2-muted">{reason}</div> : null}
                <div className="s2-muted">{en ? "Commercial Music Library. Direct Post only." : "Commercial Music Library. Alleen via Direct Post."}</div>
              </div>
              <button type="button" className="s2-quiet" onClick={() => void toggleFavorite(track)}>{favorites.includes(track.commercialMusicId) ? "★" : "☆"}</button>
              <button type="button" className={playing && !paused ? "s2-primary" : "s2-quiet"} disabled={!preview} onClick={() => playTrack(track)}>{playing && !paused ? (en ? "Pause" : "Pauzeren") : (en ? "Preview" : "Beluisteren")}</button>
              <button type="button" className="s2-primary" disabled={!clipId} onClick={() => void makeVideoOnTrack(track)}>{en ? "Make a video on this track" : "Maak een video op dit nummer"}</button>
              <button type="button" className="s2-quiet" disabled={!clipId} onClick={() => void applyOnExistingProject(track)}>{en ? "Use on existing project" : "Gebruik bij bestaand project"}</button>
              <button type="button" className="s2-quiet" onClick={() => void toggleFavorite(track)}>{en ? "Save as favorite" : "Bewaar als favoriet"}</button>
              <button type="button" className="s2-quiet" disabled={!clipId} onClick={() => void selectTrack(track)}>{selected ? (en ? "Selected" : "Gekozen") : (en ? "Select" : "Kiezen")}</button>
            </article>
          );
        })}
      </div>
    </main>
  );
}
