"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";
import { customerProjectCard, customerProjectStatus } from "@/lib/studio-2-customer-status";

type Project = {
  id: string;
  title: string | null;
  status: string;
  sourceProjectId?: string | null;
  updatedAt?: string;
  durationSeconds?: number | null;
  sceneDecision?: string | null;
  previewUrl?: string | null;
  previewKind?: "image" | "video" | null;
};

type HistoricalProject = {
  id: string;
  title: string;
  status: string;
  previewUrl: string | null;
  previewKind: "image" | "video" | null;
};

export default function ProjectsPage() {
  const [locale] = useLocale();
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

  return (
    <main>
      <h1>{locale === "en" ? "My productions" : "Mijn producties"}</h1>
      {signedOut ? <p>{locale === "en" ? "Sign in to see your videos." : "Log in om je video te zien."} <Link href="/login?next=%2Fstudio%2Fapp%2Fprojects">{locale === "en" ? "Sign in" : "Inloggen"}</Link></p> : null}
      {projects == null || historical == null ? <p>{locale === "en" ? "Loading…" : "Laden…"}</p> : null}
      {projects && historical && projects.filter((project) => !project.sourceProjectId).length === 0 && historical.filter((project) => !projects.some((known) => known.id === project.id)).length === 0 && !signedOut ? <p>{locale === "en" ? "You have no projects yet." : "Je hebt nog geen projecten."}</p> : null}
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
                <div className="s2-muted" style={{ display: "grid", height: "100%", placeItems: "center" }}>Video</div>
              ) : null}
            </div>
            <div className="s2-cap">
              <strong>{project.title || "Project"}</strong>
              <div className="s2-muted">{customerProjectStatus({ status: card.status, sceneDecision: card.sceneDecision, locale })}</div>
              {project.durationSeconds ? <div className="s2-muted">{project.durationSeconds}s</div> : null}
              {card.laterCount > 0 ? (
                <div className="s2-muted">{card.laterCount === 1 ? (locale === "en" ? "1 later version" : "1 latere versie") : `${card.laterCount} ${locale === "en" ? "later versions" : "latere versies"}`}</div>
              ) : null}
            </div>
          </Link>
          );
        })}
        {historical?.filter((project) => !projects?.some((known) => known.id === project.id)).map((project) => (
          <Link key={project.id} className="s2-card" href={`/videos/${project.id}`}>
            <div className="s2-vis">
              {project.previewKind === "video" && project.previewUrl ? (
                <div className="s2-muted" style={{ display: "grid", height: "100%", placeItems: "center" }}>Video</div>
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
        ))}
      </div>
    </main>
  );
}
