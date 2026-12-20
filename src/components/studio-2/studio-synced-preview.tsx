"use client";

import { useEffect, useRef } from "react";
import { clipSeconds, type SelectedMusic } from "@/lib/studio-selected-music";
import { musicRightsFor } from "@/lib/studio-music-rights";

export function StudioSyncedPreview({
  videoSrc,
  music,
  locale,
}: {
  videoSrc: string;
  music: SelectedMusic | null;
  locale: "nl" | "en";
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const rights = music ? musicRightsFor(music.source) : null;
  const previewUrl = music?.previewUrl && rights?.analysis.previewPlayback ? music.previewUrl : null;
  const seconds = music ? clipSeconds(music) : null;

  useEffect(() => {
    const video = videoRef.current;
    const audio = musicRef.current;
    if (!video) return;
    const sync = () => {
      if (!audio) return;
      if (Math.abs(audio.currentTime - video.currentTime) > 0.18) audio.currentTime = Math.min(video.currentTime, audio.duration || video.currentTime);
    };
    const play = () => {
      if (!audio) return;
      sync();
      void audio.play().catch(() => undefined);
    };
    const pause = () => audio?.pause();
    video.addEventListener("play", play);
    video.addEventListener("pause", pause);
    video.addEventListener("seeked", sync);
    video.addEventListener("timeupdate", sync);
    return () => {
      video.removeEventListener("play", play);
      video.removeEventListener("pause", pause);
      video.removeEventListener("seeked", sync);
      video.removeEventListener("timeupdate", sync);
    };
  }, [previewUrl, videoSrc]);

  return (
    <div className="s2-player">
      <video
        ref={videoRef}
        src={videoSrc}
        controls
        playsInline
        preload="metadata"
        onLoadedMetadata={(event) => {
          const node = event.currentTarget;
          if (node.videoWidth > 0 && node.videoHeight > 0) {
            node.parentElement?.parentElement?.style.setProperty("--s2-ar", String(node.videoWidth / node.videoHeight));
          }
        }}
      />
      {previewUrl ? <audio ref={musicRef} src={previewUrl} preload="auto" playsInline /> : null}
      {music ? (
        <p className="s2-muted">
          {locale === "en" ? "Selected music" : "Gekozen muziek"}: {music.title} — {music.artist}
          {seconds ? ` · ${seconds}s` : ""}
          {music.source === "tiktok_cml"
            ? locale === "en"
              ? ". Official TikTok preview plays with the picture. It is not stored or baked into the download."
              : ". De officiële TikTok-preview speelt mee met het beeld. Die audio wordt niet opgeslagen en niet in de download gezet."
            : ""}
        </p>
      ) : (
        <p className="s2-muted">{locale === "en" ? "No music selected." : "Er is geen muziek gekozen."}</p>
      )}
    </div>
  );
}
