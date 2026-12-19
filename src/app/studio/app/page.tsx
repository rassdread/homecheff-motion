"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { LibraryPicker, clearHomePick, replaceHomePick } from "@/components/studio-2/library-view";
import { useLocale } from "@/i18n/client";
import {
  itemFitsRole,
  STUDIO_HOME_PICKS_KEY,
  STUDIO_HOME_PROMPT_KEY,
  type LibraryItem,
  type LibraryPick,
  type StudioAssetRole,
} from "@/lib/studio-2-library";
import { customerProjectCard, customerProjectStatus } from "@/lib/studio-2-customer-status";
import { editIntentFromPrompt } from "@/lib/studio-2-media-edit";
import { useTikTokInternalAccess } from "@/components/studio-2/use-tiktok-internal-access";

type Project = {
  id: string;
  title: string | null;
  status: string;
  sourceProjectId?: string | null;
  sceneDecision?: string | null;
  previewUrl?: string | null;
  previewKind?: "image" | "video" | null;
};

const ROLES: { id: string; role: StudioAssetRole; nl: string; en: string }[] = [
  { id: "primary", role: "PRIMARY_CHARACTER", nl: "Personage", en: "Character" },
  { id: "second", role: "SECONDARY_CHARACTER", nl: "Extra personage", en: "Another character" },
  { id: "place", role: "ENVIRONMENT_REFERENCE", nl: "Locatie", en: "Location" },
  { id: "product", role: "PRODUCT_REFERENCE", nl: "Product", en: "Product" },
  { id: "clothing", role: "CLOTHING_REFERENCE", nl: "Kleding", en: "Clothing" },
  { id: "brand", role: "BRAND_REFERENCE", nl: "Merk", en: "Brand" },
  { id: "audio", role: "MUSIC_REFERENCE", nl: "Audio", en: "Audio" },
  { id: "start", role: "START_FRAME", nl: "Startbeeld", en: "Start frame" },
  { id: "middle", role: "INTERMEDIATE_FRAME", nl: "Tussenbeeld", en: "Middle frame" },
  { id: "end", role: "END_FRAME", nl: "Eindbeeld", en: "End frame" },
];

function readPrompt() {
  return window.sessionStorage.getItem(STUDIO_HOME_PROMPT_KEY) ?? "";
}

let pendingRaw: string | null = null;
let pendingCache: LibraryItem | null = null;

function readPending(): LibraryItem | null {
  const raw = window.sessionStorage.getItem("hc-studio-pending-item");
  if (raw === pendingRaw) return pendingCache;
  pendingRaw = raw;
  if (!raw) {
    pendingCache = null;
    return pendingCache;
  }
  try {
    pendingCache = JSON.parse(raw) as LibraryItem;
  } catch {
    pendingCache = null;
  }
  return pendingCache;
}

function clearPending() {
  window.sessionStorage.removeItem("hc-studio-pending-item");
  window.dispatchEvent(new Event("hc-studio-pending-item"));
}

const EMPTY_PICKS: LibraryPick[] = [];
let picksRaw = "";
let picksCache: LibraryPick[] = EMPTY_PICKS;

function readPicks(): LibraryPick[] {
  const raw = window.sessionStorage.getItem(STUDIO_HOME_PICKS_KEY) ?? "";
  if (raw === picksRaw) return picksCache;
  picksRaw = raw;
  if (!raw) {
    picksCache = EMPTY_PICKS;
    return picksCache;
  }
  try {
    const parsed = JSON.parse(raw) as LibraryPick[];
    picksCache = Array.isArray(parsed) ? parsed : EMPTY_PICKS;
  } catch {
    picksCache = EMPTY_PICKS;
  }
  return picksCache;
}

export default function StudioHomePage() {
  const router = useRouter();
  const [locale] = useLocale();
  const en = locale === "en";
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [roleMenu, setRoleMenu] = useState(false);
  const [picking, setPicking] = useState<(typeof ROLES)[number] | null>(null);
  const [roleNote, setRoleNote] = useState("");
  const [notice, setNotice] = useState("");
  const tiktokAllowed = useTikTokInternalAccess();
  const pending = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("hc-studio-pending-item", onStoreChange);
      return () => window.removeEventListener("hc-studio-pending-item", onStoreChange);
    },
    readPending,
    () => null,
  );
  const prompt = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("hc-studio-home-prompt", onStoreChange);
      return () => window.removeEventListener("hc-studio-home-prompt", onStoreChange);
    },
    readPrompt,
    () => "",
  );
  const picks = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("hc-studio-home-picks", onStoreChange);
      return () => window.removeEventListener("hc-studio-home-picks", onStoreChange);
    },
    readPicks,
    () => EMPTY_PICKS,
  );

  useEffect(() => {
    void fetch("/api/studio/creative-production", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          setProjects([]);
          return;
        }
        const body = (await response.json()) as { projects?: Project[] };
        setProjects(body.projects ?? []);
      })
      .catch(() => setProjects([]));
  }, []);

  function setPrompt(value: string) {
    window.sessionStorage.setItem(STUDIO_HOME_PROMPT_KEY, value);
    window.dispatchEvent(new Event("hc-studio-home-prompt"));
  }

  return (
    <main className="s2-home">
      <h1>{en ? "What do you want to make?" : "Wat wil je maken?"}</h1>
      <form
        className="s2-field"
        onSubmit={(event) => {
          event.preventDefault();
          const intent = editIntentFromPrompt(prompt);
          const media = picks.find((pick) => pick.item.previewUrl?.startsWith("/api/studio/library/media/") && pick.item.kind !== "audio");
          if (intent) {
            if (!media) {
              setNotice(en ? "Choose a photo or video first. This does not start a new video." : "Kies eerst een foto of video. Dit start geen nieuwe video.");
              return;
            }
            router.push(`/studio/app/library/media/${media.item.id}/edit?focus=${intent}`);
            return;
          }
          setNotice("");
          router.push(`/studio/app/presets?q=${encodeURIComponent(prompt)}`);
        }}
      >
        <textarea
          name="q"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder={en ? "Describe it, or choose below" : "Beschrijf het, of kies hieronder"}
          style={{ minHeight: 88, border: "1px solid var(--line)", borderRadius: 16, padding: 12, background: "var(--surface)" }}
        />
        <div className="s2-actions">
          <button className="s2-quiet" type="button" onClick={() => setRoleMenu(true)}>+ {en ? "Add" : "Toevoegen"}</button>
          <button className="s2-primary" type="submit">{en ? "Find an experience" : "Zoek een ervaring"}</button>
        </div>
      </form>
      {notice ? <p>{notice}</p> : null}
      {picks.length > 0 ? (
        <ul className="s2-picks">
          {picks.map((pick) => (
            <li key={pick.slotId}>
              <span className="s2-thumb s2-thumb-sm">{pick.item.previewUrl ? <span style={{ background: `center / cover no-repeat url(${JSON.stringify(pick.item.previewUrl)})` }} /> : null}</span>
              <span>{ROLES.find((role) => role.id === pick.slotId)?.[en ? "en" : "nl"] ?? pick.role}</span>
              <strong>{pick.item.name}</strong>
              <button type="button" className="s2-quiet" onClick={() => setPicking(ROLES.find((role) => role.id === pick.slotId) ?? null)}>{en ? "Replace" : "Vervangen"}</button>
              <button type="button" className="s2-quiet" onClick={() => clearHomePick(pick.slotId)}>{en ? "Remove" : "Weg"}</button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="s2-tiles">
        <Link className="s2-tile" href="/studio/app/presets?group=fun">Fun</Link>
        <Link className="s2-tile" href="/studio/app/library/media">{en ? "Photos" : "Foto’s"}</Link>
        <Link className="s2-tile" href="/studio/app/projects">Video</Link>
        <Link className="s2-tile" href="/studio/app/presets?group=business">{en ? "Ad" : "Reclame"}</Link>
        {tiktokAllowed ? <Link className="s2-tile" href="/studio/app/tiktok">{en ? "TikTok sandbox" : "TikTok-sandbox"}</Link> : null}
        {tiktokAllowed ? <Link className="s2-tile" href="/studio/app/tiktok/music">{en ? "TikTok music" : "TikTok-muziek"}</Link> : null}
      </div>
      <h2>{en ? "Continue" : "Verdergaan"}</h2>
      {projects == null ? <p>{en ? "Loading projects…" : "Projecten laden…"}</p> : null}
      {projects?.length === 0 ? <p className="s2-muted">{en ? "No video yet. Start with Fun." : "Nog geen video. Begin met Fun."}</p> : null}
      <div className="s2-grid">
        {projects?.filter((project) => !project.sourceProjectId).map((project) => {
          const card = customerProjectCard(project, projects);
          return (
          <Link key={project.id} className="s2-card" href={`/studio/app/projects/${card.hrefId}`}>
            <div className="s2-vis">
              {card.previewKind === "image" && card.previewUrl ? (
                <div role="img" aria-label={project.title || "Project"} style={{ height: "100%", background: `center / cover no-repeat url(${card.previewUrl})` }} />
              ) : null}
              {card.previewKind === "video" && card.previewUrl ? (
                <video src={`${card.previewUrl}#t=0.2`} muted playsInline preload="metadata" />
              ) : null}
            </div>
            <div className="s2-cap">
              <strong>{project.title || "Project"}</strong>
              <div className="s2-muted">{customerProjectStatus({ status: card.status, sceneDecision: card.sceneDecision, locale })}</div>
            </div>
          </Link>
          );
        })}
      </div>
      {roleMenu || pending ? (
        <div className="s2-sheet-back" role="presentation" onClick={() => { setRoleMenu(false); clearPending(); }}>
          <div className="s2-sheet" role="dialog" aria-modal="true" aria-label={en ? "Add" : "Toevoegen"} onClick={(event) => event.stopPropagation()}>
            <div className="s2-handle" />
            <div className="s2-stack">
              {roleNote ? <p className="s2-note">{roleNote}</p> : null}
              {ROLES.map((role) => (
                <button key={role.id} type="button" className="s2-row" onClick={() => {
                  if (pending) {
                    if (!itemFitsRole(pending, role.role)) {
                      setRoleNote(en ? "That file does not fit this role." : "Dit bestand past niet bij deze rol.");
                      return;
                    }
                    replaceHomePick(role.id, role.role, pending);
                    clearPending();
                    setRoleMenu(false);
                    setRoleNote("");
                    return;
                  }
                  setRoleMenu(false);
                  setPicking(role);
                }}>
                  <span>{en ? role.en : role.nl}</span>
                </button>
              ))}
            </div>
            <button type="button" className="s2-quiet" onClick={() => { setRoleMenu(false); clearPending(); }}>{en ? "Cancel" : "Annuleren"}</button>
          </div>
        </div>
      ) : null}
      {picking ? (
        <LibraryPicker
          role={picking.role}
          locale={locale}
          onClose={() => setPicking(null)}
          onUse={(item) => {
            replaceHomePick(picking.id, picking.role, item);
            setPicking(null);
          }}
        />
      ) : null}
    </main>
  );
}
