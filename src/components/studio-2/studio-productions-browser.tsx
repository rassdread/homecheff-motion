"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useLocale } from "@/i18n/client";
import { customerProjectCard, customerProjectStatus } from "@/lib/studio-2-customer-status";
import { visibleCustomerProjects } from "@/lib/studio-customer-project-view";

type Project = {
  id: string;
  title: string | null;
  status: string;
  sourceProjectId?: string | null;
  updatedAt?: string;
  durationSeconds?: number | null;
  episodeNumber?: number | null;
  versionNumber?: number | null;
  sceneDecision?: string | null;
  previewUrl?: string | null;
  previewKind?: "image" | "video" | null;
  videoUrl?: string | null;
  downloadUrl?: string | null;
  bundleKey?: string | null;
};

type HistoricalProject = {
  id: string;
  title: string;
  status: string;
  previewUrl: string | null;
  previewKind: "image" | "video" | null;
};

export type ProductionsView = "productions" | "series" | "episodes" | "downloads" | "versions";

const TITLES: Record<ProductionsView, { nl: string; en: string }> = {
  productions: { nl: "Mijn producties", en: "My productions" },
  series: { nl: "Mijn series", en: "My series" },
  episodes: { nl: "Mijn afleveringen", en: "My episodes" },
  downloads: { nl: "Mijn downloads", en: "My downloads" },
  versions: { nl: "Mijn versies", en: "My versions" },
};

export function StudioProductionsBrowser({ view }: { view: ProductionsView }) {
  const [locale] = useLocale();
  const en = locale === "en";
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [historical, setHistorical] = useState<HistoricalProject[] | null>(null);
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    void fetch("/api/studio/creative-production", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          setSignedOut(true);
          setProjects([]);
          return;
        }
        const body = (await response.json()) as { projects?: Project[] };
        setProjects(body.projects ?? []);
      })
      .catch(() => setProjects([]));
    void Promise.all(["completed", "concepts"].map((section) =>
      fetch(`/api/animations/projects?page=1&limit=50&section=${section}`, { cache: "no-store", credentials: "include" })
    )).then(async (responses) => {
      if (responses.some((response) => response.status === 401)) {
        setHistorical([]);
        return;
      }
      const rows = [];
      for (const response of responses) {
        if (!response.ok) continue;
        const body = (await response.json()) as {
          projects?: Array<{
            id?: string;
            title?: string | null;
            displayTitle?: string | null;
            status?: string;
            thumbnailUrl?: string | null;
            latestExport?: { outputVideoUrl?: string | null } | null;
          }>;
        };
        rows.push(...(body.projects ?? []));
      }
      const seen = new Set<string>();
      setHistorical(rows.flatMap((project) => {
        if (!project.id || seen.has(project.id)) return [];
        seen.add(project.id);
        const videoUrl = project.latestExport?.outputVideoUrl || null;
        return [{
          id: project.id,
          title: project.displayTitle || project.title || "Project",
          status: project.status || "",
          previewUrl: videoUrl || project.thumbnailUrl || null,
          previewKind: videoUrl ? "video" as const : project.thumbnailUrl ? "image" as const : null,
        }];
      }));
    }).catch(() => setHistorical([]));
  }, []);

  const visible = useMemo(() => {
    const rows = visibleCustomerProjects(projects ?? []);
    if (view === "series") return rows.filter((project) => Boolean(project.episodeNumber) || /serie|episode|aflevering/i.test(`${project.title ?? ""} ${project.bundleKey ?? ""}`));
    if (view === "episodes") return rows.filter((project) => Boolean(project.episodeNumber));
    if (view === "downloads") return rows.filter((project) => Boolean(project.downloadUrl || project.videoUrl));
    return rows;
  }, [projects, view]);

  return (
    <main>
      <h1>{en ? TITLES[view].en : TITLES[view].nl}</h1>
      <p className="s2-muted">
        <Link href="/studio/app/projects">{en ? "Productions" : "Producties"}</Link>
        {" · "}
        <Link href="/studio/app/series">{en ? "Series" : "Series"}</Link>
        {" · "}
        <Link href="/studio/app/episodes">{en ? "Episodes" : "Afleveringen"}</Link>
        {" · "}
        <Link href="/studio/app/downloads">{en ? "Downloads" : "Downloads"}</Link>
        {" · "}
        <Link href="/studio/app/versions">{en ? "Versions" : "Versies"}</Link>
      </p>
      {signedOut ? <p>{en ? "Sign in to see your videos." : "Log in om je video te zien."} <Link href={`/login?next=${encodeURIComponent(`/studio/app/${view === "productions" ? "projects" : view}`)}`}>{en ? "Sign in" : "Inloggen"}</Link></p> : null}
      {projects == null || historical == null ? <p>{en ? "Loading…" : "Laden…"}</p> : null}
      {projects && historical && visible.length === 0 && historical.filter((project) => !projects.some((known) => known.id === project.id)).length === 0 && !signedOut ? <p>{en ? "You have no projects yet." : "Je hebt nog geen projecten."}</p> : null}
      <div className="s2-grid">
        {visible.map((project) => {
          const card = customerProjectCard(project, projects ?? []);
          const playUrl = project.videoUrl || (card.previewKind === "video" ? card.previewUrl : null);
          return (
          <article key={project.id} className="s2-card">
            <Link href={`/studio/app/projects/${card.hrefId}`}>
              <div className="s2-vis">
                {!playUrl && card.previewKind === "image" && card.previewUrl ? (
                  <div role="img" aria-label={project.title || "Project"} style={{ height: "100%", background: `center / cover no-repeat url(${card.previewUrl})` }} />
                ) : null}
                {playUrl ? (
                  <video src={`${playUrl}#t=0.15`} muted playsInline preload="metadata"
                    onLoadedMetadata={({ currentTarget }) => { currentTarget.currentTime = Math.min(0.15, currentTarget.duration / 2); }} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : null}
              </div>
              <div className="s2-cap">
                <strong>{project.title || "Project"}</strong>
                <div className="s2-muted">{customerProjectStatus({ status: card.status, sceneDecision: card.sceneDecision, locale })}</div>
                {project.episodeNumber ? <div className="s2-muted">{en ? "Episode" : "Aflevering"} {project.episodeNumber}</div> : null}
                {project.versionNumber ? <div className="s2-muted">{en ? "Version" : "Versie"} {project.versionNumber}</div> : null}
                {project.durationSeconds ? <div className="s2-muted">{Number(project.durationSeconds.toFixed(1))}s</div> : null}
                {project.updatedAt ? <div className="s2-muted">{project.updatedAt.slice(0, 10)}</div> : null}
                {card.laterCount > 0 ? (
                  <div className="s2-muted">{card.laterCount === 1 ? (en ? "1 later version" : "1 latere versie") : `${card.laterCount} ${en ? "later versions" : "latere versies"}`}</div>
                ) : null}
              </div>
            </Link>
            <div className="s2-actions">
              <Link className="s2-quiet" href={`/studio/app/projects/${card.hrefId}`}>{en ? "Open" : "Openen"}</Link>
              {project.downloadUrl ? <a className="s2-quiet" href={project.downloadUrl} download>{en ? "Download" : "Downloaden"}</a> : null}
              {view === "versions" ? <Link className="s2-quiet" href={`/studio/app/projects/${card.hrefId}#versies`}>{en ? "Versions" : "Versies"}</Link> : null}
            </div>
          </article>
          );
        })}
        {view === "productions" ? historical?.filter((project) => !projects?.some((known) => known.id === project.id)).map((project) => (
          <Link key={project.id} className="s2-card" href={`/videos/${project.id}`}>
            <div className="s2-vis">
              {project.previewKind === "video" && project.previewUrl ? (
                <video src={project.previewUrl} muted playsInline preload="metadata" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : null}
              {project.previewKind === "image" && project.previewUrl ? (
                <div role="img" aria-label={project.title} style={{ height: "100%", background: `center / cover no-repeat url(${JSON.stringify(project.previewUrl)})` }} />
              ) : null}
            </div>
            <div className="s2-cap">
              <strong>{project.title}</strong>
              <div className="s2-muted">{customerProjectStatus({ status: project.status, locale })}</div>
            </div>
          </Link>
        )) : null}
      </div>
    </main>
  );
}
