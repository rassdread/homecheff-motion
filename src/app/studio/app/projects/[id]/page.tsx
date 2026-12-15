"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

type Version = { id: string; number: number; status: string; url: string | null; note: string | null; isDefault: boolean };
type FamilyProject = { projectId: string; title: string | null; status: string; versions: Version[] };
type Detail = {
  title: string | null;
  status: string;
  versions: Version[];
  earlierVersions: Version[];
  family?: FamilyProject[];
};

export default function ProjectPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;
  const [detail, setDetail] = useState<Detail | null>(null);
  const [active, setActive] = useState<string>("");
  const [name, setName] = useState("");
  const [quoteHc, setQuoteHc] = useState<number | null>(null);
  const [quotedChange, setQuotedChange] = useState<"name" | "music" | "volume" | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/studio/creative-production?projectId=${projectId}`, { cache: "no-store" })
      .then(async (response) => {
        if (cancelled) return;
        if (!response.ok) {
          setMessage("Dit project hoort niet bij dit account.");
          return;
        }
        const body = (await response.json()) as Detail;
        setDetail(body);
        const playable = [...(body.earlierVersions ?? []), ...(body.versions ?? [])].find((row) => row.url);
        if (playable?.url) setActive(playable.url);
      })
      .catch(() => {
        if (!cancelled) setMessage("Het project kon niet geladen worden.");
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  async function quote(change: "name" | "music" | "volume") {
    const response = await fetch("/api/studio/creative-production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage: "quote",
        presetId: "red_carpet_moment",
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
        presetId: "red_carpet_moment",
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

  return (
    <main>
      <p><Link href="/studio/app/projects">Projecten</Link></p>
      <h1>{detail?.title || "Project"}</h1>
      <p className="s2-muted">{detail?.status}</p>
      <p className="s2-note">Het beeld is lokaal testmateriaal, geen echte rode loper.</p>
      {active ? (
        <div className="s2-player">
          <video src={active} controls playsInline />
        </div>
      ) : null}
      <h2>Versies</h2>
      <div className="s2-actions">
        {versions.map((version) => (
          <button key={version.id} type="button" className="s2-quiet" onClick={() => version.url && setActive(version.url)}>
            Versie {version.number}{version.note ? ` · ${version.note}` : ""}
          </button>
        ))}
      </div>
      <h2>Bewerken</h2>
      <label className="s2-field">
        Naam
        <input value={name} onChange={(event) => { setName(event.target.value); setQuoteHc(null); setQuotedChange(null); }} />
      </label>
      <div className="s2-actions">
        <button type="button" className="s2-quiet" onClick={() => void quote("name")}>Prijs naam</button>
        <button type="button" className="s2-quiet" onClick={() => void quote("music")}>Prijs muziek</button>
        <button type="button" className="s2-quiet" onClick={() => void quote("volume")}>Prijs volume</button>
      </div>
      {quoteHc != null ? <p className="s2-price">Totaal {quoteHc} HC</p> : null}
      <div className="s2-actions">
        <button type="button" className="s2-primary" disabled={quotedChange !== "name"} onClick={() => void apply("name")}>Naam wijzigen</button>
        <button type="button" className="s2-quiet" disabled={quotedChange !== "music"} onClick={() => void apply("music")}>Muziek toevoegen</button>
        <button type="button" className="s2-quiet" disabled={quotedChange !== "volume"} onClick={() => void apply("volume")}>Volume zacht</button>
      </div>
      {message ? <p>{message}</p> : null}
    </main>
  );
}
