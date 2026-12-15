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

export default function ProjectsPage() {
  const [locale] = useLocale();
  const [projects, setProjects] = useState<Project[] | null>(null);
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
  }, []);

  return (
    <main>
      <h1>{locale === "en" ? "Projects" : "Projecten"}</h1>
      {signedOut ? <p>{locale === "en" ? "Sign in to see your videos." : "Log in om je video te zien."} <Link href="/login?next=%2Fstudio%2Fapp%2Fprojects">{locale === "en" ? "Sign in" : "Inloggen"}</Link></p> : null}
      {projects == null ? <p>{locale === "en" ? "Loading…" : "Laden…"}</p> : null}
      {projects && projects.length === 0 && !signedOut ? <p>{locale === "en" ? "You have no projects yet." : "Je hebt nog geen projecten."}</p> : null}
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
              {project.durationSeconds ? <div className="s2-muted">{project.durationSeconds}s</div> : null}
              {card.laterCount > 0 ? (
                <div className="s2-muted">{card.laterCount === 1 ? (locale === "en" ? "1 later version" : "1 latere versie") : `${card.laterCount} ${locale === "en" ? "later versions" : "latere versies"}`}</div>
              ) : null}
            </div>
          </Link>
          );
        })}
      </div>
    </main>
  );
}
