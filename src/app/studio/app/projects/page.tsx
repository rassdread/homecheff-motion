"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Project = { id: string; title: string | null; status: string };

export default function ProjectsPage() {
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
      <h1>Projecten</h1>
      {signedOut ? <p>Log in om je video te zien. <Link href="/login">Inloggen</Link></p> : null}
      {projects == null ? <p>Laden…</p> : null}
      <div className="s2-grid">
        {projects?.map((project) => (
          <Link key={project.id} className="s2-card" href={`/studio/app/projects/${project.id}`}>
            <div className="s2-vis" />
            <div className="s2-cap">
              <strong>{project.title || "Project"}</strong>
              <div className="s2-muted">{project.status}</div>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
