"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";
import { customerProjectStatus } from "@/lib/studio-2-customer-status";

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
        {projects?.filter((project) => !project.sourceProjectId).map((project) => (
          <Link key={project.id} className="s2-card" href={`/studio/app/projects/${project.id}`}>
            <div className="s2-vis">
              {project.previewKind === "image" && project.previewUrl ? (
                <div role="img" aria-label={project.title || "Project"} style={{ height: "100%", background: `center / cover no-repeat url(${project.previewUrl})` }} />
              ) : null}
              {project.previewKind === "video" && project.previewUrl ? (
                <video src={`${project.previewUrl}#t=0.2`} muted playsInline preload="metadata" />
              ) : null}
            </div>
            <div className="s2-cap">
              <strong>{project.title || (locale === "en" ? "Project" : "Project")}</strong>
              <div className="s2-muted">{customerProjectStatus({ status: project.status, sceneDecision: project.sceneDecision, locale })}</div>
              {project.durationSeconds ? <div className="s2-muted">{project.durationSeconds}s</div> : null}
              {projects.filter((row) => row.sourceProjectId === project.id).length > 0 ? (
                <div className="s2-muted">{projects.filter((row) => row.sourceProjectId === project.id).length} {locale === "en" ? "later versions" : "latere versies"}</div>
              ) : null}
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
