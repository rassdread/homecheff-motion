"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

type Quote = { totalHc: number; operations: Array<{ action: string; hc: number }> };

function CreativeConfirm() {
  const params = useSearchParams();
  const presetId = params.get("preset") || "red_carpet_moment";
  const [name, setName] = useState("");
  const [imageBase64, setImageBase64] = useState("");
  const [fileName, setFileName] = useState("");
  const [sounds, setSounds] = useState(true);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [status, setStatus] = useState("");
  const [projectId, setProjectId] = useState("");

  async function readFile(file: File) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    setImageBase64(btoa(binary));
    setFileName(file.name);
  }

  async function review() {
    const response = await fetch("/api/studio/creative-production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage: "quote",
        presetId,
        name,
        imageBase64,
        reuseSounds: sounds,
      }),
    });
    const body = await response.json();
    setQuote(body.quote ?? null);
    setStatus(body.quote ? "Offerte klaar. Er is nog niets gestart." : "De offerte kon niet worden gemaakt.");
  }

  async function confirm() {
    setStatus("Bezig. Je kunt dit scherm sluiten.");
    const response = await fetch("/api/studio/creative-production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage: "confirm",
        confirmed: true,
        presetId,
        name,
        imageBase64,
        reuseSounds: sounds,
        idempotencyKey: `browser-${presetId}-${fileName || "foto"}`,
      }),
    });
    const body = await response.json();
    if (!response.ok) {
      setStatus("De productie is niet gestart.");
      return;
    }
    setProjectId(body.projectId);
    setStatus(body.status === "completed" ? "Klaar. Dit is testbeeld, geen echte rode loper." : "De productie loopt.");
  }

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: 16, fontFamily: "sans-serif" }}>
      <h1>Rode loper</h1>
      <p>Kies een foto, een naam en de sfeer. De prijs komt van de server.</p>
      <p>Ervaring: {presetId}</p>
      <label>
        Foto
        <input
          type="file"
          accept="image/*"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void readFile(file);
          }}
        />
      </label>
      <p>{fileName || "Nog geen foto."}</p>
      <label>
        Naam
        <input value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label>
        <input type="checkbox" checked={sounds} onChange={(event) => setSounds(event.target.checked)} />
        Sfeer en sluiter hergebruiken
      </label>
      <div>
        <button type="button" onClick={() => void review()}>Bekijk prijs</button>
        <button type="button" onClick={() => void confirm()} disabled={!quote}>Bevestig productie</button>
      </div>
      {quote ? <p>Totaal {quote.totalHc} HC. Testmedia, geen echte provider.</p> : null}
      <p>{status}</p>
      {projectId ? (
        <p>
          <a href={`/videos/${projectId}`}>Open project</a>
          {" · "}
          <a href={`/api/studio/creative-production/media?projectId=${projectId}&version=1`}>Speel versie 1</a>
        </p>
      ) : null}
    </main>
  );
}

export default function Page() {
  return (
    <Suspense>
      <CreativeConfirm />
    </Suspense>
  );
}
