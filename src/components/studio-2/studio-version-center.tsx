"use client";

import Link from "next/link";
import { useState } from "react";
import { useInspectedMediaDuration, formatInspectedDuration } from "@/components/studio-2/inspected-media-duration";
import { animationProjectDownloadUrl } from "@/lib/animation-project-download";
import type { VersionCenterRow } from "@/lib/version-center-tabs";

function VersionCard(props: {
  row: VersionCenterRow;
  locale: "nl" | "en";
  onRestored: () => void;
}) {
  const nl = props.locale !== "en";
  const duration = useInspectedMediaDuration(props.row.videoUrl);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreError, setRestoreError] = useState("");
  const { row } = props;

  async function makeCurrent() {
    if (!row.renderVersionId || !window.confirm(nl ? "Dit wordt de huidige versie. De andere versies blijven staan." : "This becomes the current version. The other versions stay.")) {
      return;
    }
    setRestoreBusy(true);
    setRestoreError("");
    try {
      const res = await fetch(
        `/api/instant-premium/projects/${encodeURIComponent(row.projectId)}/render-versions/${encodeURIComponent(row.renderVersionId)}/restore`,
        { method: "POST", credentials: "include" }
      );
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(json?.error ?? (nl ? "Herstellen is mislukt." : "Could not restore."));
      }
      props.onRestored();
    } catch (error) {
      setRestoreError(error instanceof Error ? error.message : (nl ? "Herstellen is mislukt." : "Could not restore."));
    } finally {
      setRestoreBusy(false);
    }
  }

  return (
    <article className="s2-card">
      <div className="s2-vis" style={{ height: 220 }}>
        {row.videoUrl ? (
          <video src={`${row.videoUrl}#t=0.2`} muted playsInline preload="metadata" poster={row.thumbnailUrl ?? undefined} style={{ objectFit: "cover", objectPosition: "center 18%", width: "100%", height: "100%" }} />
        ) : null}
      </div>
      <div className="s2-cap">
        <strong>{row.title}</strong>
        <p className="s2-muted">
          {row.renderVersionNumber ? `${nl ? "Versie" : "Version"} ${row.renderVersionNumber}` : row.languageCode?.toUpperCase()}
          {" · "}
          {formatInspectedDuration(duration, props.locale)}
          {row.createdAt ? ` · ${new Date(row.createdAt).toLocaleDateString(nl ? "nl" : "en")}` : ""}
        </p>
        {row.isDefault ? <p>{nl ? "Huidige versie" : "Current version"}</p> : null}
        {row.versionNote ? <p className="s2-muted">{row.versionNote}</p> : null}
        <div className="s2-actions">
          <Link className="s2-primary" href={row.href}>{nl ? "Bekijken" : "View"}</Link>
          {row.canRestore ? (
            <button type="button" className="s2-quiet" disabled={restoreBusy} onClick={() => void makeCurrent()}>
              {restoreBusy ? "…" : (nl ? "Huidige versie maken" : "Make current")}
            </button>
          ) : null}
          {row.canOpenEditor ? (
            <Link className="s2-quiet" href={`/videos/${row.projectId}/edit-version${row.renderVersionId ? `?renderVersionId=${encodeURIComponent(row.renderVersionId)}` : ""}`}>
              {nl ? "Bewerken" : "Edit"}
            </Link>
          ) : null}
          {row.videoUrl ? (
            <a className="s2-quiet" href={animationProjectDownloadUrl(row.projectId, { renderVersionId: row.renderVersionId, languageExportId: row.languageExportId, languageCode: row.languageCode })}>
              {nl ? "Downloaden" : "Download"}
            </a>
          ) : null}
        </div>
        {row.cleanVideoUrl || row.timelinePrevHref || row.timelineNextHref ? (
          <details>
            <summary>{nl ? "Meer" : "More"}</summary>
            <div className="s2-stack">
              {row.cleanVideoUrl ? <Link className="s2-row" href={`${row.href}${row.href.includes("?") ? "&" : "?"}clean=1`}><span>{nl ? "Schone versie bekijken" : "View clean version"}</span></Link> : null}
              {row.timelinePrevHref ? <Link className="s2-row" href={row.timelinePrevHref}><span>{nl ? "Vorige" : "Previous"}</span></Link> : null}
              {row.timelineNextHref ? <Link className="s2-row" href={row.timelineNextHref}><span>{nl ? "Volgende" : "Next"}</span></Link> : null}
            </div>
          </details>
        ) : null}
        {restoreError ? <p>{restoreError}</p> : null}
      </div>
    </article>
  );
}

export function StudioVersionCenter(props: {
  locale: "nl" | "en";
  projectTitle: string;
  rows: VersionCenterRow[];
  onRestored: () => void;
}) {
  const nl = props.locale !== "en";
  const ordered = [...props.rows].sort((a, b) => {
    if (a.isDefault && !b.isDefault) return -1;
    if (b.isDefault && !a.isDefault) return 1;
    return (a.renderVersionNumber ?? 0) - (b.renderVersionNumber ?? 0);
  });
  const active = ordered.find((row) => row.isDefault) ?? ordered.find((row) => row.videoUrl) ?? null;

  return (
    <article>
      <h1>{props.projectTitle}</h1>
      <p className="s2-muted">{nl ? "Versies" : "Versions"}</p>
      {active ? (
        <>
          <p>{nl ? "Huidige versie" : "Current version"}{active.versionNote ? ` · ${active.versionNote}` : ` · ${active.title}`}</p>
          {active.videoUrl ? (
            <div className="s2-player">
              <video
                src={active.videoUrl}
                controls
                playsInline
                preload="metadata"
                poster={active.thumbnailUrl ?? undefined}
                onLoadedMetadata={(event) => {
                  const node = event.currentTarget;
                  if (node.videoWidth > 0 && node.videoHeight > 0) {
                    node.parentElement?.style.setProperty("--s2-ar", String(node.videoWidth / node.videoHeight));
                  }
                }}
              />
            </div>
          ) : null}
        </>
      ) : null}
      <div className="s2-stack" style={{ marginTop: 16 }}>
        {ordered.map((row) => (
          <VersionCard key={row.id} row={row} locale={props.locale} onRestored={props.onRestored} />
        ))}
      </div>
      {ordered.length === 0 ? <p>{nl ? "Er zijn nog geen versies." : "There are no versions yet."}</p> : null}
    </article>
  );
}
