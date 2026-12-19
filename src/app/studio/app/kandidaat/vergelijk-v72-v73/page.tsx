"use client";

import { useState } from "react";

function pauseOtherMedia(current: HTMLMediaElement) {
  document.querySelectorAll("audio, video").forEach((node) => {
    if (node !== current && node instanceof HTMLMediaElement) node.pause();
  });
}

const V72 = "/api/studio/approved-opening?file=onder-de-lampen-preview-v72.mp4&v=72";
const V73 = "/api/studio/approved-opening?file=onder-de-lampen-preview-v73.mp4&v=73";

export default function CompareV72V73Page() {
  const [version, setVersion] = useState<"v72" | "v73">("v73");
  const src = version === "v72" ? V72 : V73;
  return (
    <main style={{ padding: 16, maxWidth: 720 }}>
      <p><a href="/studio/app/kandidaat">Terug naar de kandidaat</a></p>
      <h1>Vergelijking versie 7.2 en 7.3</h1>
      <p>Wissel tussen de goedgekeurde versie 7.2 en de publicatiekandidaat 7.3. De speler blijft aan het einde op de eindpose.</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <button type="button" onClick={() => setVersion("v72")}>Versie 7.2</button>
        <button type="button" onClick={() => setVersion("v73")}>Versie 7.3</button>
      </div>
      <video
        key={src}
        controls
        playsInline
        preload="metadata"
        src={src}
        onPlay={(event) => pauseOtherMedia(event.currentTarget)}
        style={{ width: "100%", background: "#111", borderRadius: 12 }}
      />
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-preview-v72.mp4&download=1&v=72">Download versie 7.2</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-preview-v73.mp4&download=1&v=73">Download versie 7.3</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-compare-v72-v73.mp4&v=73">Naast elkaar, versie 7.2 en 7.3</a></p>
    </main>
  );
}
