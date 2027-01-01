"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { StudioAccessNotice } from "@/components/studio-2/studio-access-notice";
import { useLocale } from "@/i18n/client";
import {
  LIBRARY_CATEGORIES,
  assignLibraryPick,
  favoriteTarget,
  isLibraryCategoryId,
  itemFitsRole,
  removeLibraryPick,
  STUDIO_HOME_PICKS_KEY,
  type LibraryCategoryId,
  type LibraryItem,
  type LibraryPick,
  type StudioAssetRole,
} from "@/lib/studio-2-library";
import { loadLibraryCatalog, searchLibrary, type LibraryCatalog, type LibraryCollection } from "@/lib/studio-2-library-client";
import { studioLibraryMediaEditorHref } from "@/lib/studio-2-access";
import { mediaUseDestinations } from "@/lib/studio-2-media";
import { uploadStudioLibraryMedia } from "@/lib/studio-chat-upload";
import { studioPresetCards } from "@/lib/studio-preset-catalog";
import { studioLibraryThumbUrl } from "@/lib/studio-library-thumb";
import { useTikTokInternalAccess } from "@/components/studio-2/use-tiktok-internal-access";

function text(locale: string, nl: string, en: string) {
  return locale === "en" ? en : nl;
}

function readPicks(): LibraryPick[] {
  try {
    const raw = sessionStorage.getItem(STUDIO_HOME_PICKS_KEY);
    const parsed = raw ? (JSON.parse(raw) as LibraryPick[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeHomePicks(picks: LibraryPick[]) {
  sessionStorage.setItem(STUDIO_HOME_PICKS_KEY, JSON.stringify(picks));
  window.dispatchEvent(new Event("hc-studio-home-picks"));
}

function Thumb({ item }: { item: LibraryItem }) {
  if (item.previewUrl && item.kind !== "audio") {
    if (item.kind === "video") {
      const poster = item.previewUrl.includes("poster=1") ? item.previewUrl : `${item.previewUrl}${item.previewUrl.includes("?") ? "&" : "?"}poster=1`;
      return item.previewUrl.includes("/api/studio/creative-production/")
        ? <img src={poster} alt="" loading="lazy" decoding="async" />
        : <video src={item.previewUrl} muted playsInline preload="metadata" />;
    }
    const src = studioLibraryThumbUrl(item.previewUrl) ?? item.previewUrl;
    // Private previews stay on authenticated routes. Thumbs are derived, not public.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" loading="lazy" decoding="async" className={item.kind === "character" ? "s2-character-thumb" : undefined} />;
  }
  return <span>{item.kind === "video" ? "▶" : item.kind === "audio" ? "♪" : item.name.slice(0, 1)}</span>;
}

function Detail({
  item,
  locale,
  collections,
  favorite,
  onClose,
  onUse,
  onChanged,
}: {
  item: LibraryItem;
  locale: string;
  collections: LibraryCollection[];
  favorite: boolean;
  onClose: () => void;
  onUse?: (item: LibraryItem) => void;
  onChanged: () => void;
}) {
  const target = favoriteTarget(item);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function toggleFavorite() {
    if (!target) return;
    setBusy(true);
    const response = await fetch("/api/studio/library/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...target, favorite: !favorite }),
    });
    setBusy(false);
    if (!response.ok) {
      setMessage(text(locale, "Favoriet is niet opgeslagen.", "The favorite was not saved."));
      return;
    }
    onChanged();
  }

  async function addToCollection(collectionId: string) {
    setBusy(true);
    const response = await fetch("/api/studio/library/collections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "add_member", collectionId, assetId: item.id }),
    });
    setBusy(false);
    setMessage(response.ok ? text(locale, "Toegevoegd aan de collectie.", "Added to the collection.") : text(locale, "De collectie weigerde dit bestand.", "The collection refused this file."));
    if (response.ok) onChanged();
  }

  async function remove() {
    setBusy(true);
    const response = await fetch(`/api/studio/library/assets/${item.id}/delete`, { method: "POST" });
    setBusy(false);
    if (response.status === 409) {
      setMessage(text(locale, "Dit bestand hoort nog bij een project.", "This file is still used by a project."));
      return;
    }
    if (!response.ok) {
      setMessage(text(locale, "Verwijderen is niet gelukt.", "Could not remove it."));
      return;
    }
    onChanged();
    onClose();
  }

  const editor =
    item.kind === "character" ? `/studio/characters/${item.id}` :
    item.kind === "location" ? `/studio/locations/${item.id}` :
    item.kind === "world" ? `/studio/worlds/${item.id}` :
    item.kind === "prop" ? `/studio/props/${item.id}` :
    item.kind === "preset" ? (studioPresetCards().find((card) => card.id === item.id)?.href ?? `/studio/creative?preset=${encodeURIComponent(item.id)}`) :
    null;

  return (
    <div className="s2-sheet-back" role="presentation" onClick={onClose}>
      <div className="s2-sheet" role="dialog" aria-modal="true" aria-label={item.name} onClick={(event) => event.stopPropagation()}>
        <div className="s2-handle" />
        <div
          className="s2-detail-preview"
          style={item.width && item.height ? { ["--s2-ar" as string]: String(item.width / item.height) } : undefined}
        >
          {item.kind === "video" && item.previewUrl ? (
            <video src={item.previewUrl} controls playsInline preload="metadata" onPlay={(event) => pauseOthers(event.currentTarget)} />
          ) : item.kind === "audio" && item.previewUrl ? (
            <audio src={item.previewUrl} controls preload="metadata" onPlay={(event) => pauseOthers(event.currentTarget)} />
          ) : item.previewUrl ? (
            <div role="img" aria-label={item.name} style={{ width: "100%", height: "100%", background: `center / contain no-repeat url(${JSON.stringify(item.previewUrl)})` }} />
          ) : (
            <div className="s2-vis" />
          )}
        </div>
        <h2>{item.name}</h2>
        {item.previewUrl?.startsWith("/api/studio/library/media/") ? (
          <form
            className="s2-actions"
            onSubmit={(event) => {
              event.preventDefault();
              const title = String(new FormData(event.currentTarget).get("title") ?? "").trim();
              if (!title || title === item.name) return;
              setBusy(true);
              void fetch(`/api/studio/library/assets/${item.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title }),
              }).then((response) => {
                setBusy(false);
                setMessage(response.ok ? text(locale, "Naam opgeslagen.", "Name saved.") : text(locale, "De naam is niet opgeslagen.", "The name was not saved."));
                if (response.ok) onChanged();
              });
            }}
          >
            <input name="title" defaultValue={item.name} aria-label={text(locale, "Naam", "Name")} />
            <button type="submit" className="s2-quiet" disabled={busy}>{text(locale, "Naam", "Name")}</button>
          </form>
        ) : null}
        {item.width && item.height ? <p className="s2-muted">{item.width} × {item.height}</p> : null}
        {item.durationSeconds ? <p className="s2-muted">{Math.round(item.durationSeconds)}s</p> : null}
        <div className="s2-actions">
          {onUse ? <button type="button" className="s2-primary" onClick={() => onUse(item)}>{text(locale, "Gebruiken", "Use")}</button> : null}
          {editor ? <Link className="s2-quiet" href={editor}>{text(locale, "Openen", "Open")}</Link> : null}
          {target ? (
            <button type="button" className="s2-quiet" disabled={busy} onClick={() => void toggleFavorite()}>
              {favorite ? text(locale, "Favoriet weg", "Unfavorite") : text(locale, "Favoriet", "Favorite")}
            </button>
          ) : null}
          {item.downloadUrl ? <a className="s2-quiet" href={item.downloadUrl}>{text(locale, "Downloaden", "Download")}</a> : null}
          {target?.targetKind === "asset" ? (
            <button type="button" className="s2-quiet" disabled={busy} onClick={() => void remove()}>{text(locale, "Verwijderen", "Remove")}</button>
          ) : null}
        </div>
        {target?.targetKind === "asset" && collections.length > 0 ? (
          <label className="s2-field">
            {text(locale, "Collectie", "Collection")}
            <select onChange={(event) => { if (event.target.value) void addToCollection(event.target.value); }}>
              <option value="">{text(locale, "Kies", "Choose")}</option>
              {collections.map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}
            </select>
          </label>
        ) : null}
        {item.previewUrl?.startsWith("/api/studio/library/media/") ? (
          <MediaTools item={item} locale={locale} onChanged={onChanged} onMessage={setMessage} />
        ) : null}
        {message ? <p role="status">{message}</p> : null}
        <button type="button" className="s2-quiet" onClick={onClose}>{text(locale, "Sluiten", "Close")}</button>
      </div>
    </div>
  );
}

function MediaTools({
  item,
  locale,
  onChanged,
  onMessage,
}: {
  item: LibraryItem;
  locale: string;
  onChanged: () => void;
  onMessage: (value: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const kind = item.kind === "video" || item.kind === "audio" ? item.kind : "image";
  const destinations = mediaUseDestinations(kind);

  async function run(body: Record<string, unknown>, done: string) {
    setBusy(true);
    const response = await fetch(`/api/studio/library/media/${item.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = (await response.json().catch(() => null)) as { messageNl?: string } | null;
    setBusy(false);
    onMessage(response.ok ? done : payload?.messageNl || text(locale, "Dit is niet gelukt.", "That did not work."));
    if (response.ok) onChanged();
  }

  function chooseRole(role: string) {
    const destination = destinations.find((row) => row.role === role);
    if (!destination) return;
    const picks = readPicks().filter((pick) => pick.slotId !== destination.id);
    const assigned = assignLibraryPick(picks, { slotId: destination.id, role: role as StudioAssetRole, item });
    if (!assigned) {
      onMessage(text(locale, "Deze keuze past niet bij die rol.", "This file does not fit that role."));
      return;
    }
    writeHomePicks(assigned);
    const preset = role === "PRODUCT_REFERENCE" ? "product_showcase" : role === "ENVIRONMENT_REFERENCE" || role === "CLOTHING_REFERENCE" ? "score_goal" : "red_carpet_moment";
    window.location.assign(role === "REFERENCE_ONLY" ? "/studio/app/library/media" : `/studio/creative?preset=${preset}`);
  }

  return (
    <div className="s2-stack">
      <p className="s2-muted">{text(locale, "Het origineel blijft staan. Een bewerking wordt een nieuw bestand.", "The original stays. An edit becomes a new file.")}</p>
      <label className="s2-field">
        {text(locale, "Gebruiken voor", "Use for")}
        <select defaultValue="" onChange={(event) => { if (event.target.value) chooseRole(event.target.value); }}>
          <option value="">{text(locale, "Kies", "Choose")}</option>
          {destinations.map((row) => <option key={row.role} value={row.role}>{text(locale, row.nl, row.en)}</option>)}
        </select>
      </label>
      <div className="s2-actions">
        {kind !== "audio" ? <Link className="s2-primary" href={studioLibraryMediaEditorHref(item.id)}>{text(locale, "Bewerken", "Edit")}</Link> : null}
        {kind === "image" ? <button type="button" className="s2-quiet" disabled={busy} onClick={() => void run({ op: "crop" }, text(locale, "Vierkant opgeslagen. Het origineel blijft.", "Square saved. The original remains."))}>{text(locale, "Vierkant", "Square")}</button> : null}
        {kind === "video" ? <button type="button" className="s2-quiet" disabled={busy} onClick={() => void run({ op: "frame" }, text(locale, "Beeld opgeslagen.", "Frame saved."))}>{text(locale, "Beeld pakken", "Grab a frame")}</button> : null}
        {kind === "video" ? <button type="button" className="s2-quiet" disabled={busy} onClick={() => void run({ op: "trim" }, text(locale, "Eerste seconde opgeslagen.", "First second saved."))}>{text(locale, "Eerste seconde", "First second")}</button> : null}
        {kind === "video" ? <button type="button" className="s2-quiet" disabled={busy} onClick={() => void run({ op: "audio" }, text(locale, "Geluid apart opgeslagen.", "Audio saved separately."))}>{text(locale, "Geluid apart", "Audio apart")}</button> : null}
        <button type="button" className="s2-quiet" disabled={busy} onClick={() => void run({ confirm: false }, text(locale, "Inhoudelijke analyse is niet gestart.", "Content analysis was not started."))}>{text(locale, "Analyse niet starten", "Do not analyse")}</button>
      </div>
      {kind === "video" ? <p className="s2-muted">{text(locale, "Beweging overnemen en een persoon vervangen zijn nog niet beschikbaar.", "Taking over movement and replacing a person are not available yet.")}</p> : null}
    </div>
  );
}

function MediaUpload({ locale, onUploaded }: { locale: string; onUploaded: () => void }) {
  const [message, setMessage] = useState("");

  async function send(list: FileList | null) {
    const files = [...(list ?? [])];
    if (files.length === 0) return;
    setMessage(text(locale, "Bezig met opslaan…", "Saving…"));
    let saved = 0;
    let note = "";
    for (const file of files) {
      try {
        await uploadStudioLibraryMedia(file, () => undefined, locale === "en");
        saved += 1;
      } catch (error) {
        note = error instanceof Error ? error.message : text(locale, "Een bestand is geweigerd.", "One file was refused.");
      }
    }
    setMessage(note || text(locale, `${saved} opgeslagen.`, `${saved} saved.`));
    if (saved > 0) onUploaded();
  }

  return (
    <div className="s2-stack">
      <label className="s2-drop">
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,audio/*" multiple capture="environment" onChange={(event) => void send(event.target.files)} />
        <span>{text(locale, "Foto, video of geluid toevoegen", "Add a photo, video or sound")}</span>
      </label>
      {message ? <p role="status">{message}</p> : null}
    </div>
  );
}

function pauseOthers(current: HTMLMediaElement) {
  document.querySelectorAll("audio, video").forEach((node) => {
    if (node !== current && node instanceof HTMLMediaElement) node.pause();
  });
}

export function LibraryPicker({
  role,
  locale,
  onClose,
  onUse,
  acceptItem,
  selectedIds,
}: {
  role: StudioAssetRole;
  locale: string;
  onClose: () => void;
  onUse: (item: LibraryItem) => void;
  acceptItem?: (item: LibraryItem) => boolean;
  selectedIds?: readonly string[];
}) {
  const [catalog, setCatalog] = useState<LibraryCatalog | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LibraryItem[] | null>(null);
  const [searchFor, setSearchFor] = useState("");
  const [visibleCount, setVisibleCount] = useState(24);

  useEffect(() => {
    void loadLibraryCatalog().then(setCatalog);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!catalog || !q) return;
    const handle = window.setTimeout(() => {
      void searchLibrary(q, catalog.items).then((rows) => {
        setSearchFor(q);
        setResults(rows);
      });
    }, 250);
    return () => window.clearTimeout(handle);
  }, [catalog, query]);

  const items = ((query.trim() && searchFor === query.trim() ? results : null) ?? catalog?.items ?? []).filter(acceptItem ?? ((item) => itemFitsRole(item, role)));

  return (
    <div className="s2-sheet-back" role="presentation" onClick={onClose}>
      <div className="s2-sheet" role="dialog" aria-modal="true" aria-label={text(locale, "Bibliotheek", "Library")} onClick={(event) => event.stopPropagation()}>
        <div className="s2-handle" />
        <div className="s2-lib-head">
          <strong>{text(locale, "Uit mijn bibliotheek", "From my library")}</strong>
          <button type="button" className="s2-quiet" onClick={onClose}>{selectedIds ? text(locale, "Klaar", "Done") : text(locale, "Annuleren", "Cancel")}</button>
        </div>
        <label className="s2-field">
          <span className="s2-muted">{text(locale, "Zoek in je bibliotheek", "Search your library")}</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        {items.length === 0 ? <p className="s2-muted">{text(locale, "Niets gevonden voor deze keuze.", "Nothing matches this choice.")}</p> : null}
        <div className="s2-grid">
          {items.slice(0, visibleCount).map((item) => (
            <button key={item.key} type="button" className="s2-card s2-pick" aria-pressed={selectedIds?.includes(item.id)} onClick={() => onUse(item)}>
              <div className="s2-vis s2-thumb"><Thumb item={item} /></div>
              <div className="s2-cap"><strong>{item.name}</strong>{item.subtitle ? <span className="s2-muted">{item.subtitle}</span> : null}{item.previewUrl ? null : <span className="s2-muted">{text(locale, "Voorbeeld ontbreekt", "Preview missing")}</span>}</div>
            </button>
          ))}
        </div>
        {items.length > visibleCount ? (
          <button type="button" className="s2-quiet" onClick={() => setVisibleCount((count) => count + 24)}>
            {text(locale, "Meer laden", "Load more")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function LibraryExperience({ category }: { category?: LibraryCategoryId }) {
  const [locale] = useLocale();
  const tiktokAllowed = useTikTokInternalAccess();
  const [catalog, setCatalog] = useState<LibraryCatalog | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LibraryItem[] | null>(null);
  const [searchFor, setSearchFor] = useState("");
  const [open, setOpen] = useState<LibraryItem | null>(null);
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState("all");
  const [loadFailed, setLoadFailed] = useState(false);

  function reload() {
    void loadLibraryCatalog().then((next) => {
      setLoadFailed(false);
      setCatalog(next);
    }).catch(() => setLoadFailed(true));
  }

  useEffect(() => {
    reload();
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!catalog || !q) return;
    const handle = window.setTimeout(() => {
      void searchLibrary(q, catalog.items).then((rows) => {
        setSearchFor(q);
        setResults(rows);
      });
    }, 250);
    return () => window.clearTimeout(handle);
  }, [catalog, query]);

  const favoriteKeys = useMemo(() => new Set(catalog?.favorites.map((item) => item.key) ?? []), [catalog]);
  const visible = useMemo(() => {
    const source = (query.trim() && searchFor === query.trim() ? results : null) ?? catalog?.items ?? [];
    const scoped = category
      ? source.filter((item) => item.categoryId === category || (category === "media" && (item.previewUrl?.startsWith("/api/studio/library/media/") || item.previewUrl?.includes("/api/studio/creative-production/"))))
      : source;
    if (filter === "all") return scoped;
    const collection = catalog?.collections.find((row) => row.id === filter);
    if (collection) return scoped.filter((item) => collection.assetIds.includes(item.id));
    return scoped.filter((item) => item.subtitle === filter || item.kind === filter);
  }, [catalog, category, filter, query, results, searchFor]);

  if (loadFailed) {
    return <StudioAccessNotice problem="failed" retryHref="/studio/app/library" backHref="/studio/app" />;
  }
  if (!catalog) return <p>{text(locale, "Bibliotheek laden…", "Loading library…")}</p>;
  if (catalog.unauthorized) {
    return <StudioAccessNotice problem="auth" retryHref="/studio/app/library" backHref="/studio/app" />;
  }

  const title = category ? LIBRARY_CATEGORIES.find((row) => row.id === category) : null;

  return (
    <main className="s2-library">
      <div className="s2-lib-head">
        <h1 className="s2-lib-title">{title ? text(locale, title.nl, title.en) : text(locale, "Bibliotheek", "Library")}</h1>
        {!category ? (
          <button type="button" className="s2-primary" onClick={() => setAdding(true)}>+ {text(locale, "Toevoegen", "Add")}</button>
        ) : null}
      </div>
      <label className="s2-field">
        <span className="s2-muted">{text(locale, "Zoek in je bibliotheek", "Search your library")}</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>

      {!category && !query.trim() && catalog.recent.length > 0 ? (
        <>
          <h2>{text(locale, "Recent gebruikt", "Recently used")}</h2>
          <div className="s2-scroll">
            {catalog.recent.map((item) => (
              <button key={item.key} type="button" className="s2-card s2-pick" onClick={() => setOpen(item)}>
                <div className="s2-vis s2-thumb"><Thumb item={item} /></div>
                <div className="s2-cap"><strong>{item.name}</strong></div>
              </button>
            ))}
          </div>
        </>
      ) : null}

      {!category && !query.trim() && tiktokAllowed ? (
        <p>
          <Link href="/studio/app/tiktok/music">{text(locale, "TikTok-muziekbibliotheek", "TikTok music library")}</Link>
        </p>
      ) : null}

      {!category && !query.trim() ? (
        <div className="s2-cats">
          {LIBRARY_CATEGORIES.map((row) => {
            const preview = catalog.items.find((item) => item.categoryId === row.id && item.previewUrl && item.kind !== "video" && item.kind !== "audio");
            return (
              <Link key={row.id} className={`s2-cat s2-cat-${row.id}`} href={`/studio/app/library/${row.id}`}>
                <span className="s2-cat-preview">{preview?.previewUrl ? <span style={{ background: `center / contain no-repeat url(${JSON.stringify(studioLibraryThumbUrl(preview.previewUrl) ?? preview.previewUrl)})` }} /> : row.nl.slice(0, 1)}</span>
                <strong>{text(locale, row.nl, row.en)}</strong>
                <span className="s2-muted">{catalog.counts[row.id]}</span>
              </Link>
            );
          })}
        </div>
      ) : null}

      {!category && !query.trim() && catalog.favorites.length > 0 ? (
        <>
          <h2>{text(locale, "Favorieten", "Favorites")}</h2>
          <ItemGrid items={catalog.favorites} locale={locale} onOpen={setOpen} />
        </>
      ) : null}

      {!category && !query.trim() && catalog.collections.length > 0 ? (
        <>
          <h2>{text(locale, "Collecties", "Collections")}</h2>
          <div className="s2-stack">
            {catalog.collections.map((collection) => (
              <button key={collection.id} type="button" className="s2-row" onClick={() => setFilter(collection.id)}>
                <span>{collection.name}</span>
                <span className="s2-muted">{collection.assetIds.length}</span>
              </button>
            ))}
          </div>
        </>
      ) : null}

      {!category && !query.trim() ? (
        <p className="s2-muted"><Link href="/studio/app/account/storage">{text(locale, "Opslag", "Storage")}</Link></p>
      ) : null}

      {category === "media" ? <MediaUpload locale={locale} onUploaded={reload} /> : null}
      {category ? <CategoryFilters category={category} locale={locale} filter={filter} onFilter={setFilter} /> : null}

      {(category || query.trim() || filter !== "all") ? (
        visible.length === 0 ? (
          <EmptyCategory category={category} locale={locale} searched={Boolean(query.trim())} />
        ) : (
          <ItemGrid items={visible} locale={locale} onOpen={setOpen} />
        )
      ) : null}

      {open ? (
        <Detail
          item={open}
          locale={locale}
          collections={catalog.collections}
          favorite={favoriteKeys.has(open.key)}
          onClose={() => setOpen(null)}
          onChanged={reload}
          onUse={(item) => {
            sessionStorage.setItem("hc-studio-pending-item", JSON.stringify(item));
            window.location.assign("/studio/app");
          }}
        />
      ) : null}

      {adding ? (
        <div className="s2-sheet-back" role="presentation" onClick={() => setAdding(false)}>
          <div className="s2-sheet" role="dialog" aria-modal="true" aria-label={text(locale, "Toevoegen", "Add")} onClick={(event) => event.stopPropagation()}>
            <div className="s2-handle" />
            <div className="s2-stack">
              <Link href="/studio/app/library/personages/new">{text(locale, "Nieuw personage", "New character")}</Link>
              <Link href="/studio/app/library/media">{text(locale, "Media toevoegen", "Add media")}</Link>
              <Link href="/studio/locations/new">{text(locale, "Nieuwe locatie", "New location")}</Link>
              <Link href="/studio/worlds/new">{text(locale, "Nieuwe wereld", "New world")}</Link>
              <Link href="/studio/props/new">{text(locale, "Nieuw object", "New object")}</Link>
            </div>
            <button type="button" className="s2-quiet" onClick={() => setAdding(false)}>{text(locale, "Annuleren", "Cancel")}</button>
          </div>
        </div>
      ) : null}
    </main>
  );
}

function kindLabel(value: string, locale: string) {
  if (value === "image") return text(locale, "Foto", "Photo");
  if (value === "video") return "Video";
  if (value === "audio") return text(locale, "Geluid", "Sound");
  return value;
}

function ItemGrid({ items, locale, onOpen }: { items: LibraryItem[]; locale: string; onOpen: (item: LibraryItem) => void }) {
  const [visibleCount, setVisibleCount] = useState(24);
  return (
    <>
      <div className="s2-grid">
        {items.slice(0, visibleCount).map((item) => (
          <button key={item.key} type="button" className="s2-card s2-pick" onClick={() => onOpen(item)}>
            <div className="s2-vis s2-thumb"><Thumb item={item} /></div>
            <div className="s2-cap">
              <strong>{item.name}</strong>
              {item.subtitle ? <div className="s2-muted">{kindLabel(item.subtitle, locale)}</div> : null}
            </div>
          </button>
        ))}
      </div>
      {items.length > visibleCount ? (
        <button type="button" className="s2-quiet" onClick={() => setVisibleCount((count) => count + 24)}>
          {text(locale, "Meer laden", "Load more")}
        </button>
      ) : null}
    </>
  );
}

function CategoryFilters({
  category,
  locale,
  filter,
  onFilter,
}: {
  category: LibraryCategoryId;
  locale: string;
  filter: string;
  onFilter: (value: string) => void;
}) {
  const filters: Record<LibraryCategoryId, [string, string, string][]> = {
    personages: [["all", "Mijn personages", "My characters"]],
    media: [["all", "Alles", "All"], ["image", "Foto's", "Photos"], ["video", "Video's", "Videos"], ["audio", "Audio", "Audio"]],
    audio: [["all", "Alles", "All"], ["audio", "Muziek", "Music"]],
    plaatsen: [["all", "Alles", "All"], ["world", "Werelden", "Worlds"], ["location", "Locaties", "Locations"], ["prop", "Objecten", "Objects"]],
    merk: [["all", "Huisstijl", "Brand"]],
    presets: [["all", "Ontdekken", "Discover"], ["Mijn preset", "Mijn presets", "My presets"]],
  };
  return (
    <div className="s2-actions">
      {filters[category].map(([id, nl, en]) => (
        <button key={id} type="button" className={filter === id ? "s2-primary" : "s2-quiet"} onClick={() => onFilter(id)}>{text(locale, nl, en)}</button>
      ))}
      {category === "personages" ? <Link className="s2-quiet" href="/studio/app/library/personages/new">{text(locale, "Nieuw personage", "New character")}</Link> : null}
      {category === "audio" ? <p className="s2-muted">{text(locale, "De gedeelde muziekcatalogus staat uit.", "The shared music catalog is off.")}</p> : null}
    </div>
  );
}

function EmptyCategory({ category, locale, searched }: { category?: LibraryCategoryId; locale: string; searched: boolean }) {
  if (searched) return <p className="s2-muted">{text(locale, "Niets gevonden.", "Nothing found.")}</p>;
  if (category === "audio") {
    return <p className="s2-muted">{text(locale, "Nog geen eigen audio. Gedeelde muziek blijft uit tot de rechten gecontroleerd zijn.", "No audio yet. Shared music stays off until the rights are checked.")}</p>;
  }
  if (category === "merk") return <p className="s2-muted">{text(locale, "Nog geen huisstijl.", "No brand kit yet.")}</p>;
  if (category === "plaatsen") {
    return <p><Link href="/studio/locations/new">{text(locale, "Nieuwe locatie", "New location")}</Link></p>;
  }
  if (category === "media") return <p className="s2-muted">{text(locale, "Nog geen foto of video.", "No photo or video yet.")}</p>;
  return <p className="s2-muted">{text(locale, "Nog niets in deze groep.", "Nothing in this group yet.")}</p>;
}

export function libraryCategoryFromParam(value: string): LibraryCategoryId | null {
  return isLibraryCategoryId(value) ? value : null;
}

export function replaceHomePick(slotId: string, role: StudioAssetRole, item: LibraryItem): LibraryPick[] | null {
  const next = assignLibraryPick(readPicks(), { slotId, role, item });
  if (next) writeHomePicks(next);
  return next;
}

export function clearHomePick(slotId: string) {
  writeHomePicks(removeLibraryPick(readPicks(), slotId));
}
