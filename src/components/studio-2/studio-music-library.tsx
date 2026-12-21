"use client";

import { useEffect, useRef, useState } from "react";
import { CHRISTMAS_REGGAE_VARIANTS } from "@/lib/studio-christmas-reggae-variants";

type LibraryTrack = {
  id: string;
  title: string;
  style: string;
  description: string;
  source: string;
  rights: string;
  durationSeconds: number | null;
  previewUrl: string | null;
  costLabel: string | null;
  selectable: boolean;
  reusable: boolean;
};

export function StudioMusicLibrary({
  tracks,
  admin,
  onSelect,
}: {
  tracks?: LibraryTrack[];
  admin?: boolean;
  onSelect?: (id: string) => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const items: LibraryTrack[] = tracks ?? CHRISTMAS_REGGAE_VARIANTS.map((variant) => ({
    id: variant.id,
    title: variant.titleNl,
    style: variant.styleNl,
    description: variant.descriptionNl,
    source: "Gegenereerde muziek, nog niet gemaakt",
    rights: "Rechten nog niet bevestigd",
    durationSeconds: variant.durationSeconds,
    previewUrl: null,
    costLabel: admin ? `Geschat $${variant.estimatedUsd.toFixed(3)}` : null,
    selectable: false,
    reusable: false,
  }));

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setProgress(audio.duration ? audio.currentTime / audio.duration : 0);
    const onEnd = () => {
      setPlayingId(null);
      setProgress(0);
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnd);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnd);
    };
  }, []);

  function play(track: LibraryTrack) {
    const audio = audioRef.current;
    if (!audio || !track.previewUrl) return;
    if (playingId && playingId !== track.id) audio.pause();
    if (playingId === track.id) {
      audio.pause();
      setPlayingId(null);
      return;
    }
    audio.src = track.previewUrl;
    void audio.play().then(() => setPlayingId(track.id)).catch(() => setPlayingId(null));
  }

  function seek(value: number) {
    const audio = audioRef.current;
    if (!audio || !audio.duration) return;
    audio.currentTime = value * audio.duration;
    setProgress(value);
  }

  return (
    <section className="s2-stack" aria-label="Muziekbibliotheek">
      <audio ref={audioRef} preload="none" />
      {items.map((track) => (
        <article key={track.id} className="s2-card" style={{ padding: 12 }}>
          <strong>{track.title}</strong>
          <p className="s2-muted">{track.style}</p>
          <p>{track.description}</p>
          <p className="s2-muted">{track.source} · {track.rights}{track.durationSeconds ? ` · ${Math.round(track.durationSeconds)} s` : ""}</p>
          {admin && track.costLabel ? <p className="s2-muted">{track.costLabel}</p> : null}
          <div className="s2-actions">
            <button type="button" className="s2-quiet" onClick={() => play(track)} disabled={!track.previewUrl}>
              {playingId === track.id ? "Pauze" : "Afspelen"}
            </button>
            {track.selectable ? <button type="button" className="s2-primary" onClick={() => onSelect?.(track.id)}>Kies deze muziek</button> : null}
            {track.reusable ? <button type="button" className="s2-quiet" onClick={() => onSelect?.(track.id)}>Opnieuw gebruiken</button> : null}
          </div>
          {playingId === track.id ? (
            <input aria-label={`Voortgang ${track.title}`} type="range" min={0} max={1} step={0.01} value={progress} onChange={(event) => seek(Number(event.target.value))} />
          ) : null}
        </article>
      ))}
    </section>
  );
}
