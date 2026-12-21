"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatInspectedDuration } from "@/components/studio-2/inspected-media-duration";

type VersionOption = { key: string; label: string };

type Props = {
  locale: "nl" | "en";
  title: string;
  statusLabel: string;
  createdLabel: string;
  versionLabel: string | null;
  versionNote: string | null;
  viewingActive: boolean;
  videoSrc: string | null;
  cleanSrc: string | null;
  poster: string | null;
  editHref: string;
  versionsHref: string;
  downloadHref: string | null;
  sharePath: string;
  versions: VersionOption[];
  selectedKey: string | null;
  onVersionChange: (key: string) => void;
  hcUsed: number | null;
  continueHref: string | null;
  newVersionHref: string;
  onRename: () => void;
  deleteBusy: boolean;
  deleteError: string | null;
  onDelete: () => void;
  startClean?: boolean;
};

export function StudioCustomerProject(props: Props) {
  const nl = props.locale !== "en";
  const [playingClean, setPlayingClean] = useState(Boolean(props.startClean));
  const [duration, setDuration] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [playbackError, setPlaybackError] = useState(false);
  const src = playingClean && props.cleanSrc ? props.cleanSrc : props.videoSrc;

  useEffect(() => {
    queueMicrotask(() => {
      setPlayingClean(Boolean(props.startClean));
      setDuration(null);
      setPlaybackError(false);
    });
  }, [props.videoSrc, props.selectedKey, props.startClean]);

  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ title: props.title, url: new URL(props.sharePath, window.location.origin).toString() });
        return;
      }
    } catch {
      return;
    }
    try {
      await navigator.clipboard.writeText(new URL(props.sharePath, window.location.origin).toString());
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <article>
      <p className="s2-muted">{nl ? "Mijn video's" : "My videos"}</p>
      <h1>{props.title}</h1>
      <p className="s2-muted">
        {props.viewingActive ? (nl ? "Huidige versie" : "Current version") : (nl ? "Andere versie bekijken" : "Viewing another version")}
        {props.versionLabel ? ` · ${props.versionLabel}` : ""}
        {" · "}
        {props.statusLabel}
        {" · "}
        {formatInspectedDuration(duration, props.locale)}
      </p>
      {props.versionNote ? <p className="s2-muted">{props.versionNote}</p> : null}
      {props.versions.length > 1 ? (
        <label className="s2-field">
          <span>{nl ? "Versie" : "Version"}</span>
          <select
            value={props.selectedKey ?? ""}
            onChange={(event) => props.onVersionChange(event.target.value)}
          >
            {props.versions.map((version) => (
              <option key={version.key} value={version.key}>{version.label}</option>
            ))}
          </select>
        </label>
      ) : null}
      {src ? (
        <div className="s2-player" style={{ marginTop: 16 }}>
          <video
            key={src}
            src={src}
            controls
            playsInline
            preload="metadata"
            poster={props.poster ?? undefined}
            onLoadedMetadata={(event) => {
              const node = event.currentTarget;
              const value = node.duration;
              setDuration(Number.isFinite(value) && value > 0.05 ? value : null);
              setPlaybackError(false);
              if (node.videoWidth > 0 && node.videoHeight > 0) {
                node.parentElement?.style.setProperty("--s2-ar", String(node.videoWidth / node.videoHeight));
              }
            }}
            onError={() => setPlaybackError(true)}
          />
        </div>
      ) : (
        <p>{nl ? "Er is nog geen afspeelbare video." : "There is no playable video yet."}</p>
      )}
      {playbackError ? <p>{nl ? "Deze video kan nu niet worden afgespeeld." : "This video cannot be played right now."}</p> : null}
      <div className="s2-actions">
        <Link className="s2-primary" href={props.editHref}>{nl ? "Bewerken" : "Edit"}</Link>
        <Link className="s2-quiet" href={props.versionsHref}>{nl ? "Versies" : "Versions"}</Link>
        {props.downloadHref ? (
          <a className="s2-quiet" href={props.downloadHref}>{nl ? "Downloaden" : "Download"}</a>
        ) : null}
        <button type="button" className="s2-quiet" onClick={() => void share()}>
          {copied ? (nl ? "Link gekopieerd" : "Link copied") : (nl ? "Delen" : "Share")}
        </button>
      </div>
      <details className="s2-stack" style={{ marginTop: 16 }}>
        <summary>{nl ? "Meer" : "More"}</summary>
        <div className="s2-stack">
          {props.continueHref ? <Link className="s2-row" href={props.continueHref}><span>{nl ? "Verder maken" : "Continue"}</span></Link> : null}
          <Link className="s2-row" href={props.newVersionHref}><span>{nl ? "Nieuwe versie" : "New version"}</span></Link>
          <button type="button" className="s2-row" onClick={props.onRename}><span>{nl ? "Hernoemen" : "Rename"}</span></button>
          {props.cleanSrc ? (
            <button type="button" className="s2-row" onClick={() => setPlayingClean((value) => !value)}>
              <span>{playingClean ? (nl ? "Versie met tekst" : "Version with text") : (nl ? "Schone video" : "Clean video")}</span>
            </button>
          ) : null}
          <div className="s2-row">
            <span>{nl ? "Projectgegevens" : "Project details"}</span>
            <span className="s2-muted">{props.createdLabel}</span>
          </div>
          <div className="s2-row">
            <span>{nl ? "Kosten en verbruik" : "Cost and usage"}</span>
            <span>{props.hcUsed == null ? (nl ? "Verbruik niet beschikbaar" : "Usage unavailable") : `${props.hcUsed} HC`}</span>
          </div>
        </div>
      </details>
      <details style={{ marginTop: 12 }}>
        <summary>{nl ? "Project verwijderen" : "Delete project"}</summary>
        <button type="button" className="s2-quiet" disabled={props.deleteBusy} onClick={props.onDelete} style={{ marginTop: 8 }}>
          {props.deleteBusy ? (nl ? "Bezig…" : "Working…") : (nl ? "Verwijderen" : "Delete")}
        </button>
        {props.deleteError ? <p>{props.deleteError}</p> : null}
      </details>
    </article>
  );
}
