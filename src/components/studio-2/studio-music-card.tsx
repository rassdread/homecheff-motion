"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { clipSeconds, publicationPlatformsFor, type SelectedMusic } from "@/lib/studio-selected-music";
import { musicRightsFor } from "@/lib/studio-music-rights";

export function StudioMusicCard({
  music,
  en,
  onChange,
  onRemove,
}: {
  music: SelectedMusic;
  en: boolean;
  onChange?: () => void;
  onRemove?: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const seconds = clipSeconds(music);
  const rights = musicRightsFor(music.source);
  const platforms = publicationPlatformsFor(music);

  function toggle() {
    const audio = audioRef.current;
    if (!audio || !music.previewUrl) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }
    void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  }

  return (
    <article className="s2-stack" style={{ border: "1px solid var(--line)", borderRadius: 14, padding: 12, background: "var(--surface)" }}>
      <div className="s2-row" style={{ alignItems: "center", gap: 12, border: 0, padding: 0, background: "transparent" }}>
        {music.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={music.thumbnailUrl} alt="" width={56} height={56} style={{ borderRadius: 8, objectFit: "cover", flex: "0 0 auto" }} />
        ) : (
          <span className="s2-thumb s2-thumb-sm" aria-hidden="true">♪</span>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <strong style={{ overflowWrap: "anywhere" }}>{music.title}</strong>
          <div className="s2-muted">{music.artist}</div>
          <div className="s2-muted">
            {seconds != null ? `${seconds}s fragment` : (en ? "Duration unknown" : "Duur onbekend")}
            {music.rankPosition != null ? ` · #${music.rankPosition}` : ""}
            {music.countryCode ? ` · ${music.countryCode}` : ""}
            {music.genre ? ` · ${music.genre}` : ""}
            {music.dateRange ? ` · ${music.dateRange}` : ""}
          </div>
          <div className="s2-muted">
            {en ? "Publish" : "Publiceren"}: {platforms.join(", ") || (en ? "none yet" : "nog geen")}
          </div>
        </div>
      </div>
      <p className="s2-muted" style={{ margin: 0, overflowWrap: "anywhere" }}>
        {music.source === "tiktok_cml"
          ? (en ? "TikTok preview only. Direct Post uses the official song clip." : "Alleen TikTok-preview. Direct Post gebruikt het officiële fragment.")
          : (en ? rights.notesEn : rights.notesNl)}
      </p>
      {music.previewUrl ? <audio ref={audioRef} src={music.previewUrl} preload="none" onEnded={() => setPlaying(false)} /> : null}
      <div className="s2-actions" style={{ flexWrap: "wrap" }}>
        <button type="button" className="s2-quiet" disabled={!music.previewUrl} onClick={toggle}>
          {playing ? (en ? "Pause" : "Pauzeren") : (en ? "Play" : "Afspelen")}
        </button>
        {onChange ? <button type="button" className="s2-quiet" onClick={onChange}>{en ? "Change music" : "Muziek wijzigen"}</button> : <Link className="s2-quiet" href="/studio/app/tiktok/music">{en ? "Change music" : "Muziek wijzigen"}</Link>}
        {onRemove ? <button type="button" className="s2-quiet" onClick={onRemove}>{en ? "Remove music" : "Muziek verwijderen"}</button> : null}
      </div>
    </article>
  );
}
