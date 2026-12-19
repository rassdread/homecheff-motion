"use client";

import { useState } from "react";

function pauseOtherMedia(current: HTMLMediaElement) {
  document.querySelectorAll("audio, video").forEach((node) => {
    if (node !== current && node instanceof HTMLMediaElement) node.pause();
  });
}

const BRANDED = "/api/studio/approved-opening?file=onder-de-lampen-preview-v73.mp4&v=73";
const PLAIN = "/api/studio/approved-opening?file=onder-de-lampen-zonder-studio-v73.mp4&v=73";

export default function CompareBrandingPage() {
  const [branded, setBranded] = useState(true);
  const src = branded ? BRANDED : PLAIN;
  return (
    <main style={{ padding: 16, maxWidth: 720 }}>
      <p><a href="/studio/app/kandidaat">Terug naar de kandidaat</a></p>
      <h1>Vergelijking Studio-branding aan en uit</h1>
      <p>Dezelfde aflevering, dezelfde ondertiteling en dezelfde commerciële afsluiting. Alleen de permanente Studio-balk verschilt. De speler blijft aan het einde op de eindpose.</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <button type="button" onClick={() => setBranded(true)}>Met Studio-branding</button>
        <button type="button" onClick={() => setBranded(false)}>Zonder Studio-branding</button>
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
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-preview-v73.mp4&download=1&v=73">Download met Studio-branding</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-zonder-studio-v73.mp4&download=1&v=73">Download zonder Studio-branding</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-compare-branding-v73.mp4&v=73">Naast elkaar, branding aan en uit</a></p>
    </main>
  );
}
