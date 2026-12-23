"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";
import { customerProjectStatus } from "@/lib/studio-2-customer-status";
import { customerProgressText } from "@/lib/studio-live-customer-progress";
import { StudioSyncedPreview } from "@/components/studio-2/studio-synced-preview";
import type { SelectedMusic } from "@/lib/studio-selected-music";

type Version = { id: string; number: number; status: string; url: string | null; note: string | null; isDefault: boolean };
type FamilyProject = { projectId: string; title: string | null; status: string; versions: Version[] };
type Detail = {
  title: string | null;
  status: string;
  versions: Version[];
  earlierVersions: Version[];
  family?: FamilyProject[];
  presetId?: string | null;
  sceneDecision?: string | null;
  fingerprint?: string | null;
  sceneUrl?: string | null;
  durationSeconds?: number | null;
  width?: number | null;
  height?: number | null;
  versionNumber?: number | null;
  updatedAt?: string | null;
  episodeNumber?: number | null;
  downloadUrl?: string | null;
  assets?: {
    srt?: string | null;
    audio?: string | null;
    dialogue?: string | null;
    commercial?: string | null;
    subtitled?: string | null;
    clean?: string | null;
    sfx?: string | null;
    standalone?: string | null;
    tiktok?: string | null;
    full?: string | null;
    branded?: string | null;
    mobile?: string | null;
    archive?: string | null;
    nomusic?: string | null;
    last10?: string | null;
    endcard?: string | null;
  } | null;
  music?: SelectedMusic | null;
  srtText?: string | null;
};

export default function ProjectPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;
  const [locale] = useLocale();
  const en = locale === "en";
  const say = (nl: string, english: string) => (en ? english : nl);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [active, setActive] = useState<string>("");
  const [name, setName] = useState("");
  const [change, setChange] = useState<"name" | "music" | "volume" | null>(null);
  const [quoteHc, setQuoteHc] = useState<number | null>(null);
  const [quotedChange, setQuotedChange] = useState<"name" | "music" | "volume" | null>(null);
  const [message, setMessage] = useState("");
  const [previewMode, setPreviewMode] = useState<"full" | "tiktok" | "clean" | "nosubs" | "master">("full");

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/studio/creative-production?projectId=${projectId}`, { cache: "no-store" })
      .then(async (response) => {
        if (cancelled) return;
        if (response.status === 401) {
          setMessage(locale === "en" ? "Sign in to open this project." : "Log in om dit project te openen.");
          return;
        }
        if (!response.ok) {
          setMessage(locale === "en" ? "This project is not available." : "Dit project is niet beschikbaar.");
          return;
        }
        const body = (await response.json()) as Detail;
        const playableVersion = [...(body.earlierVersions ?? []), ...(body.versions ?? [])].some((row) => row.url);
        if (body.presetId?.startsWith("music-concept") && !playableVersion) {
          window.location.replace(`/studio/app/proposal?musicConcept=${encodeURIComponent(projectId)}`);
          return;
        }
        setDetail(body);
        const playable = [...(body.versions ?? [])].reverse().find((row) => row.isDefault && row.url)
          ?? [...(body.versions ?? [])].reverse().find((row) => row.url)
          ?? [...(body.earlierVersions ?? [])].reverse().find((row) => row.url);
        if (body.assets?.full) setActive(body.assets.full);
        else if (playable?.url) setActive(playable.url);
        else if (body.assets?.standalone) setActive(body.assets.standalone);
      })
      .catch(() => {
        if (!cancelled) setMessage(en ? "The project could not be loaded." : "Het project kon niet geladen worden.");
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, locale, en]);

  async function decideScene(stage: "approve" | "reject") {
    if (!detail?.fingerprint) return;
    setMessage(stage === "approve" ? "De scène wordt gebruikt." : "De scène is niet gebruikt.");
    const decided = await fetch("/api/studio/creative-production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage, projectId, fingerprint: detail.fingerprint }),
    });
    if (!decided.ok) {
      setMessage("Deze keuze hoort niet meer bij de scène.");
      return;
    }
    if (stage === "reject") {
      window.location.reload();
      return;
    }
    const resumed = await fetch("/api/studio/creative-production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage: "resume", projectId }),
    });
    const body = await resumed.json();
    if (!resumed.ok) {
      setMessage("Beweging is niet gestart.");
      return;
    }
    window.location.href = `/studio/app/projects/${body.projectId ?? projectId}`;
  }

  async function openInEditor(url: string) {
    setMessage("Video openen in de editor. Dit start geen nieuwe beweging.");
    const fileResponse = await fetch(url);
    if (!fileResponse.ok) {
      setMessage("De video kon niet worden geopend.");
      return;
    }
    const blob = await fileResponse.blob();
    const body = new FormData();
    body.set("file", new File([blob], "studio-video.mp4", { type: blob.type || "video/mp4" }));
    const saved = await fetch("/api/studio/library/media", { method: "POST", body });
    const payload = (await saved.json().catch(() => null)) as { asset?: { id?: string }; messageNl?: string } | null;
    if (!saved.ok || !payload?.asset?.id) {
      setMessage(payload?.messageNl || "De editor is niet geopend.");
      return;
    }
    window.location.assign(`/studio/app/library/media/${payload.asset.id}/edit`);
  }

  async function quote(change: "name" | "music" | "volume") {
    const response = await fetch("/api/studio/creative-production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage: "quote",
        presetId: detail?.presetId || "red_carpet_moment",
        name,
        change,
        projectId,
        reusePreparedPlate: true,
      }),
    });
    const body = await response.json();
    setQuoteHc(body.quote?.totalHc ?? null);
    setQuotedChange(body.quote ? change : null);
  }

  async function apply(change: "name" | "music" | "volume") {
    if (quoteHc == null || quotedChange !== change) return;
    setMessage("Nieuwe versie wordt gemaakt.");
    const response = await fetch("/api/studio/creative-production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage: "confirm",
        confirmed: true,
        presetId: detail?.presetId || "red_carpet_moment",
        name,
        change,
        projectId,
        reusePreparedPlate: true,
        idempotencyKey: `studio2-${projectId}-${change}-${name}-${quoteHc}`,
      }),
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage("De wijziging is niet uitgevoerd.");
      return;
    }
    window.location.href = `/studio/app/projects/${body.projectId}`;
  }

  const versions = (detail?.family?.length
    ? detail.family.flatMap((row) => row.versions.map((version) => ({ ...version, id: `${row.projectId}-${version.id}` })))
    : [...(detail?.earlierVersions ?? []), ...(detail?.versions ?? [])]);

  if (!detail) {
    return (
      <main>
        <h1>{locale === "en" ? "Project" : "Project"}</h1>
        <p>{message || (locale === "en" ? "Loading…" : "Laden…")}</p>
        {message.includes("Log in") || message.includes("Sign in") ? <p><Link href={`/login?next=${encodeURIComponent(`/studio/app/projects/${projectId}`)}`}>{locale === "en" ? "Sign in" : "Inloggen"}</Link></p> : null}
      </main>
    );
  }

  return (
    <main>
      <h1>{detail.title || "Project"}</h1>
      <p className="s2-muted">{detail.status === "generating" || detail.status === "processing" || detail.status === "rendering" || detail.status === "needs_review" ? customerProgressText(detail.status === "needs_review" ? "needs_review" : detail.status === "rendering" ? "finishing" : detail.status === "processing" ? "bringing_to_life" : "making_images", en ? "en" : "nl") : customerProjectStatus({ status: detail.status, sceneDecision: detail.sceneDecision, locale })}</p>
      {detail.durationSeconds || detail.versionNumber || detail.episodeNumber || detail.updatedAt ? (
        <p className="s2-muted">
          {detail.episodeNumber ? `${say("Aflevering", "Episode")} ${detail.episodeNumber}` : ""}
          {detail.durationSeconds ? `${detail.episodeNumber ? " · " : ""}${detail.durationSeconds}s` : ""}
          {detail.width && detail.height ? ` · ${detail.width}×${detail.height}` : ""}
          {detail.versionNumber ? ` · ${say("Versie", "Version")} ${detail.versionNumber}` : ""}
          {detail.updatedAt ? ` · ${new Date(detail.updatedAt).toLocaleString(en ? "en-GB" : "nl-NL")}` : ""}
        </p>
      ) : null}
      {(detail.status === "awaiting_first_approval" || detail.status === "awaiting_final_approval") ? (
        <p><Link href={`/studio/app/projects/${projectId}/review`}>{say("Open de beoordeling", "Open the review")}</Link></p>
      ) : null}
      {detail?.sceneDecision === "pending" && detail.sceneUrl ? (
        <section>
          <h2>{say("Je scène staat klaar", "Your scene is ready")}</h2>
          <div className="s2-preview" role="img" aria-label={say("Voorbereide scène", "Prepared scene")} style={{ height: 220, background: `center / cover no-repeat url(${detail.sceneUrl})` }} />
          <p className="s2-muted">{say("Beweging start pas als je deze scène gebruikt. Sluiten van de browser bewaart deze keuze.", "Motion starts only after you use this scene. Closing the browser keeps this choice.")}</p>
          <div className="s2-actions">
            <button type="button" className="s2-primary" onClick={() => void decideScene("approve")}>{say("Gebruik deze scène", "Use this scene")}</button>
            <button type="button" className="s2-quiet" onClick={() => void decideScene("reject")}>{say("Niet gebruiken", "Do not use it")}</button>
          </div>
        </section>
      ) : null}
      {detail?.sceneDecision === "rejected" ? <p>{say("Deze scène is niet gebruikt. Beweging is niet gestart.", "This scene was not used. Motion did not start.")}</p> : null}
      {active ? (
        <>
          <StudioSyncedPreview
            videoSrc={active}
            music={detail.music ?? null}
            locale={en ? "en" : "nl"}
            srtText={detail.srtText}
            burnedInSubtitles={previewMode === "full"}
            standalonePreview={previewMode !== "tiktok"}
          />
          <div className="s2-actions">
            <button type="button" className={previewMode === "full" ? "s2-primary" : "s2-quiet"} onClick={() => { setPreviewMode("full"); if (detail.assets?.full) setActive(detail.assets.full); }}>{say("Volledige video", "Full video")}</button>
            <button type="button" className={previewMode === "tiktok" ? "s2-primary" : "s2-quiet"} onClick={() => { setPreviewMode("tiktok"); if (detail.assets?.tiktok) setActive(detail.assets.tiktok); }}>{say("TikTok-voorbeeld", "TikTok preview")}</button>
            <button type="button" className={previewMode === "clean" ? "s2-primary" : "s2-quiet"} onClick={() => { setPreviewMode("clean"); if (detail.assets?.standalone) setActive(detail.assets.standalone); }}>{say("Zonder Studio-balk", "Without Studio bar")}</button>
            <button type="button" className={previewMode === "nosubs" ? "s2-primary" : "s2-quiet"} onClick={() => { setPreviewMode("nosubs"); if (detail.assets?.branded) setActive(detail.assets.branded); }}>{say("Zonder ondertiteling", "Without subtitles")}</button>
            <button type="button" className={previewMode === "master" ? "s2-primary" : "s2-quiet"} onClick={() => { setPreviewMode("master"); if (detail.assets?.tiktok) setActive(detail.assets.tiktok); }}>{say("Schone master", "Clean master")}</button>
          </div>
          <div className="s2-actions">
            <button type="button" className="s2-primary" onClick={() => { const node = document.querySelector("video"); if (node instanceof HTMLVideoElement) void node.play(); }}>{say("Afspelen", "Play")}</button>
            <button type="button" className="s2-primary" onClick={() => void openInEditor(active)}>{say("Opnieuw bewerken", "Edit again")}</button>
            <a className="s2-quiet" download href={`${detail.assets?.full || detail.assets?.standalone || active}${((detail.assets?.full || detail.assets?.standalone || active).includes("?") ? "&" : "?")}download=1`}>{say("Downloaden", "Download")}</a>
            <button type="button" className="s2-quiet" onClick={() => { void navigator.clipboard.writeText(window.location.href); setMessage(say("Projectlink gekopieerd. Delen blijft een bewuste keuze.", "Project link copied. Sharing stays a conscious choice.")); }}>{say("Delen", "Share")}</button>
            <a className="s2-quiet" href="#versies">{say("Versies bekijken", "View versions")}</a>
          </div>
          <details className="s2-download-more">
            <summary>{say("Meer downloads", "More downloads")}</summary>
            <div className="s2-actions">
              {detail.assets?.tiktok ? <a className="s2-quiet" href={`${detail.assets.tiktok}&download=1`}>{say("Download TikTok-versie", "Download TikTok version")}</a> : null}
              {detail.assets?.standalone ? <a className="s2-quiet" href={`${detail.assets.standalone}&download=1`}>{say("Download zonder Studio-balk", "Download without Studio bar")}</a> : null}
              {detail.assets?.branded ? <a className="s2-quiet" href={`${detail.assets.branded}&download=1`}>{say("Download zonder ondertiteling", "Download without subtitles")}</a> : null}
              {detail.assets?.clean ? <a className="s2-quiet" href={`${detail.assets.clean}&download=1`}>{say("Download schone master", "Download clean master")}</a> : null}
              {detail.assets?.subtitled ? <a className="s2-quiet" href={`${detail.assets.subtitled}&download=1`}>{say("Download ondertiteld", "Download subtitled")}</a> : null}
              {detail.assets?.srt ? <a className="s2-quiet" href={`${detail.assets.srt}&download=1`}>{say("Download SRT", "Download SRT")}</a> : null}
              {detail.assets?.audio ? <a className="s2-quiet" href={`${detail.assets.audio}&download=1`}>{say("Download audiomaster", "Download audio master")}</a> : null}
              {detail.assets?.dialogue ? <a className="s2-quiet" href={`${detail.assets.dialogue}&download=1`}>{say("Download dialoog", "Download dialogue")}</a> : null}
              {detail.assets?.sfx ? <a className="s2-quiet" href={`${detail.assets.sfx}&download=1`}>{say("Download geluidseffecten", "Download sound effects")}</a> : null}
              {detail.assets?.commercial ? <a className="s2-quiet" href={`${detail.assets.commercial}&download=1`}>{say("Download commercial", "Download commercial")}</a> : null}
              {detail.assets?.mobile ? <a className="s2-quiet" href={`${detail.assets.mobile}&download=1`}>{say("Download mobiele versie", "Download mobile version")}</a> : null}
              {detail.assets?.archive ? <a className="s2-quiet" href={`${detail.assets.archive}&download=1`}>{say("Download HQ-master", "Download HQ master")}</a> : null}
              {detail.assets?.nomusic ? <a className="s2-quiet" href={`${detail.assets.nomusic}&download=1`}>{say("Download zonder muziek", "Download without music")}</a> : null}
              {detail.assets?.last10 ? <a className="s2-quiet" href={`${detail.assets.last10}&download=1`}>{say("Download laatste 10 seconden", "Download last 10 seconds")}</a> : null}
              {detail.assets?.endcard ? <a className="s2-quiet" href={`${detail.assets.endcard}&download=1`}>{say("Download eindkaart", "Download end card")}</a> : null}
            </div>
          </details>
          {versions.length > 1 ? (
            <p className="s2-muted">{say("Vergelijk versies via de knoppen hieronder. De nieuwste standaardversie opent eerst.", "Compare versions with the buttons below. The latest default version opens first.")}</p>
          ) : null}
        </>
      ) : null}
      <h2 id="versies">{say("Versies", "Versions")}</h2>
      <div className="s2-actions">
        {versions.map((version) => (
          <button key={version.id} type="button" className="s2-quiet" onClick={() => version.url && setActive(version.url)}>
            {say("Versie", "Version")} {version.number}{version.note ? ` · ${version.note}` : ""}
          </button>
        ))}
      </div>
      <p className="s2-muted">
        <Link href={`/studio/app?reuse=${encodeURIComponent(projectId)}`}>{say("Opnieuw gebruiken in een nieuwe productie", "Reuse in a new production")}</Link>
      </p>
      <h2>{say("Aanpassen", "Change")}</h2>
      <div className="s2-actions">
        <button type="button" className={change === "name" ? "s2-primary" : "s2-quiet"} onClick={() => { setChange("name"); setQuoteHc(null); }}>{say("Naam aanpassen", "Change name")}</button>
        <button type="button" className={change === "music" ? "s2-primary" : "s2-quiet"} onClick={() => { setChange("music"); setQuoteHc(null); }}>{say("Muziek wijzigen", "Change music")}</button>
        <button type="button" className={change === "volume" ? "s2-primary" : "s2-quiet"} onClick={() => { setChange("volume"); setQuoteHc(null); }}>{say("Volume aanpassen", "Change volume")}</button>
      </div>
      {change === "name" ? (
        <label className="s2-field">
          {say("Naam", "Name")}
          <input value={name} onChange={(event) => { setName(event.target.value); setQuoteHc(null); setQuotedChange(null); }} />
        </label>
      ) : null}
      {change ? (
        <div className="s2-actions">
          <button type="button" className="s2-quiet" onClick={() => void quote(change)}>{say("Prijs bekijken", "See price")}</button>
          {quotedChange === change && quoteHc != null ? (
            <button type="button" className="s2-primary" onClick={() => void apply(change)}>{quoteHc === 0 ? say("Gratis bevestigen", "Confirm for free") : `${say("Bevestigen", "Confirm")} · ${quoteHc} HC`}</button>
          ) : null}
        </div>
      ) : null}
      {message ? <p>{message}</p> : null}
    </main>
  );
}
