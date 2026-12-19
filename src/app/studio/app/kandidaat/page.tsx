"use client";

import { useState } from "react";
import { LAMP_PREVIEW_BEATS, StoryboardPlayer } from "@/components/studio/storyboard-player";

function pauseOtherMedia(current: HTMLMediaElement) {
  document.querySelectorAll("audio, video").forEach((node) => {
    if (node !== current && node instanceof HTMLMediaElement) node.pause();
  });
}

const PREVIEW = "/api/studio/approved-opening?file=onder-de-lampen-preview-v73.mp4&v=73";
const WITHOUT = "/api/studio/approved-opening?file=onder-de-lampen-zonder-studio-v73.mp4&v=73";
const PREVIOUS = "/api/studio/approved-opening?file=onder-de-lampen-preview-v72.mp4&v=72";
const EP1_ORIGINAL = "/api/studio/approved-opening?file=alles-uit-eigen-tuin-original.mp4&v=73";
const EP1_BRANDED = "/api/studio/approved-opening?file=alles-uit-eigen-tuin-branded.mp4&v=73";

export default function CandidatePage() {
  const [lamp, setLamp] = useState<"v73" | "v72" | "plain">("v73");
  const lampSrc = lamp === "v72" ? PREVIOUS : lamp === "plain" ? WITHOUT : PREVIEW;
  return (
    <main style={{ padding: 16, maxWidth: 720 }}>
      <h1>Onder de lampen</h1>
      <p>Versie 7.3, publicatiekandidaat, 46,21 seconden, 1080×1920. De speler blijft aan het einde op de eindpose. Speel er steeds maar één af.</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <button type="button" onClick={() => setLamp("v73")}>Versie 7.3 met Studio-branding</button>
        <button type="button" onClick={() => setLamp("plain")}>Versie 7.3 zonder Studio-branding</button>
        <button type="button" onClick={() => setLamp("v72")}>Versie 7.2</button>
      </div>
      <video
        key={lampSrc}
        controls
        playsInline
        preload="metadata"
        src={lampSrc}
        onPlay={(event) => pauseOtherMedia(event.currentTarget)}
        style={{ width: "100%", background: "#111", borderRadius: 12 }}
      />
      <p><a href={PREVIEW}>Afspelen publicatieversie v7.3</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-preview-v73.mp4&download=1&v=73">Download publicatieversie v7.3</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-zonder-studio-v73.mp4&download=1&v=73">Download zonder permanente Studio-branding</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-clean-v73.mp4&download=1&v=73">Download clean master</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-branded-v73.mp4&download=1&v=73">Download branded master</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-subonly-v73.mp4&download=1&v=73">Download alleen ondertiteling</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-audio-v73.wav&download=1&v=73">Download audiomaster</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-nl-v73.srt&download=1&v=73">Download SRT</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-cover-v73.jpg&v=73">Omslag</a></p>
      <p><a href="/studio/app/kandidaat/vergelijk-v72-v73">Vergelijking v7.2 en v7.3</a></p>
      <p><a href="/studio/app/kandidaat/vergelijk-branding">Vergelijking branding aan en uit</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-dialogue-v73.wav&download=1&v=73">Download dialoogspoor</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-music-v73.wav&download=1&v=73">Download muziekspoor</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-effects-v73.wav&download=1&v=73">Download effectenspoor</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-timeline-v73.json&v=73">Bewerkbare tijdlijn</a></p>
      <p><a href="/studio/app">Klantvoorbeeld brandingkeuze</a></p>
      <h2>Alles uit eigen tuin</h2>
      <p>Eerste aflevering. Het origineel blijft zonder permanente branding. De nieuwe export gebruikt dezelfde Studio-balk.</p>
      <video controls playsInline preload="metadata" src={EP1_BRANDED} onPlay={(event) => pauseOtherMedia(event.currentTarget)} style={{ width: "100%", background: "#111", borderRadius: 12 }} />
      <p><a href={EP1_ORIGINAL}>Origineel zonder permanente branding</a></p>
      <p><a href="/api/studio/approved-opening?file=alles-uit-eigen-tuin-branded.mp4&download=1&v=73">Download gebrande eerste aflevering</a></p>
      <h2>Terugval</h2>
      <p><a href={PREVIOUS}>Vorige preview v7.2</a></p>
      <p><a href="/api/studio/approved-opening?file=onder-de-lampen-preview-v71.mp4&v=71">Vorige preview v7.1</a></p>
      <StoryboardPlayer
        title="Kandidaat met geluid"
        beats={LAMP_PREVIEW_BEATS}
        src="/api/studio/customer-speech-order?projectId=local-episode-onder-de-lampen&mix=complete-v71"
      />
    </main>
  );
}
