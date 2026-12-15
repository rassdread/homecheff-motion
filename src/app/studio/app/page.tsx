"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Project = { id: string; title: string | null; status: string; sourceProjectId?: string | null };

export default function StudioHomePage() {
  const [projects, setProjects] = useState<Project[] | null>(null);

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

  return (
    <main className="s2-home">
      <h1>Wat wil je maken?</h1>
      <form action="/studio/app/presets" className="s2-field">
        <textarea name="q" placeholder="Beschrijf het, of kies hieronder" style={{ minHeight: 88, border: "1px solid var(--line)", borderRadius: 16, padding: 12, background: "var(--surface)" }} />
        <div className="s2-actions">
          <button className="s2-primary" type="submit">Zoek een ervaring</button>
        </div>
      </form>
      <div className="s2-tiles">
        <Link className="s2-tile" href="/studio/app/presets?group=fun">Fun</Link>
        <Link className="s2-tile" href="/studio/app/presets?group=sport">Foto’s</Link>
        <Link className="s2-tile" href="/studio/app/projects">Video</Link>
        <Link className="s2-tile" href="/studio/app/presets?group=business">Reclame</Link>
      </div>
      <h2>Verdergaan</h2>
      {projects == null ? <p>Projecten laden…</p> : null}
      {projects?.length === 0 ? <p className="s2-muted">Nog geen video. Begin met Fun.</p> : null}
      <div className="s2-grid">
        {projects?.filter((project) => !project.sourceProjectId).map((project) => (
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
