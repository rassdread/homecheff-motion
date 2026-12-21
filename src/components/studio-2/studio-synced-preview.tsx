"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { clipSeconds, type SelectedMusic } from "@/lib/studio-selected-music";
import { musicRightsFor } from "@/lib/studio-music-rights";
import { defaultAudioLayers, previewMusicVolumeAt, previewVolumeAppliesOnlyInStudio, RECOMMENDED_PREVIEW_BALANCE } from "@/lib/studio-audio-layers";
import { cueAtTime, type LiveSubtitleCue } from "@/lib/studio-live-subtitles";

type SpeechWindow = { start: number; end: number; punchline?: boolean };

function parseSrt(srt: string | null | undefined): LiveSubtitleCue[] {
  if (!srt?.trim()) return [];
  return srt.split(/\n\s*\n/).flatMap((block) => {
    const lines = block.trim().split("\n");
    const stamp = lines[1] ?? "";
    const match = stamp.match(/(\d+):(\d+):(\d+),(\d+)\s+-->\s+(\d+):(\d+):(\d+),(\d+)/);
    if (!match) return [];
    const toSeconds = (h: string, m: string, s: string, ms: string) => Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;
    return [{
      start: toSeconds(match[1]!, match[2]!, match[3]!, match[4]!),
      end: toSeconds(match[5]!, match[6]!, match[7]!, match[8]!),
      text: lines.slice(2).join("\n"),
    }];
  });
}

export function StudioSyncedPreview({
  videoSrc,
  music,
  locale,
  srtText,
  burnedInSubtitles = false,
  standalonePreview = false,
}: {
  videoSrc: string;
  music: SelectedMusic | null;
  locale: "nl" | "en";
  srtText?: string | null;
  burnedInSubtitles?: boolean;
  standalonePreview?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const rights = music ? musicRightsFor(music.source) : null;
  const previewUrl = !standalonePreview && music?.previewUrl && rights?.analysis.previewPlayback ? music.previewUrl : null;
  const seconds = music ? clipSeconds(music) : null;
  const recommended = defaultAudioLayers();
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [musicVolume, setMusicVolume] = useState(recommended.musicPreviewVolume);
  const [dialogueVolume, setDialogueVolume] = useState(recommended.dialogueVolume);
  const [sfxVolume, setSfxVolume] = useState(recommended.sfxVolume);
  const [showSubtitles, setShowSubtitles] = useState(!burnedInSubtitles);
  const [activeCue, setActiveCue] = useState<string>("");
  const overlaySubtitles = !burnedInSubtitles && showSubtitles;
  const cues = useMemo(() => parseSrt(srtText), [srtText]);
  const speechWindows = useMemo<SpeechWindow[]>(() => cues.map((cue) => ({
    start: cue.start,
    end: cue.end,
    punchline: /twintig|vijf|gisteren/i.test(cue.text),
  })), [cues]);

  useEffect(() => {
    const video = videoRef.current;
    const audio = musicRef.current;
    if (!video) return;
    video.volume = Math.max(0, Math.min(1, dialogueVolume));
    const applyMusic = () => {
      if (!audio) return;
      audio.volume = previewMusicVolumeAt({
        time: video.currentTime,
        speechWindows,
        baseVolume: musicVolume,
        musicEnabled,
      });
    };
    const sync = () => {
      if (!audio) return;
      if (Math.abs(audio.currentTime - video.currentTime) > 0.18) audio.currentTime = Math.min(video.currentTime, audio.duration || video.currentTime);
      applyMusic();
      if (overlaySubtitles) setActiveCue(cueAtTime(cues, video.currentTime)?.text ?? "");
      else setActiveCue("");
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
    applyMusic();
    return () => {
      video.removeEventListener("play", play);
      video.removeEventListener("pause", pause);
      video.removeEventListener("seeked", sync);
      video.removeEventListener("timeupdate", sync);
    };
  }, [previewUrl, videoSrc, musicEnabled, musicVolume, dialogueVolume, sfxVolume, speechWindows, cues, overlaySubtitles]);

  return (
    <div className="s2-player">
      <div style={{ position: "relative" }}>
        <video
          ref={videoRef}
          src={videoSrc}
          controls
          playsInline
          preload="metadata"
          onLoadedMetadata={(event) => {
            const node = event.currentTarget;
            if (node.videoWidth > 0 && node.videoHeight > 0) {
              node.parentElement?.parentElement?.parentElement?.style.setProperty("--s2-ar", String(node.videoWidth / node.videoHeight));
            }
          }}
        />
        {activeCue ? (
          <p style={{
            position: "absolute",
            left: "8%",
            right: "8%",
            bottom: "16%",
            margin: 0,
            padding: "10px 16px",
            color: "#fff",
            fontSize: 22,
            lineHeight: 1.25,
            textAlign: "center",
            background: "rgba(28,28,28,0.82)",
            borderRadius: 16,
            whiteSpace: "pre-line",
            pointerEvents: "none",
          }}
          >
            {activeCue}
          </p>
        ) : null}
      </div>
      {previewUrl ? <audio ref={musicRef} src={previewUrl} preload="auto" playsInline /> : null}
      <div className="s2-actions" style={{ flexWrap: "wrap" }}>
        <label>{locale === "en" ? "Music" : "Muziek"} <input type="checkbox" checked={musicEnabled} onChange={(event) => setMusicEnabled(event.target.checked)} /></label>
        <label>{locale === "en" ? "Music volume" : "Muziekvolume"} <input type="range" min={0} max={0.2} step={0.005} value={musicVolume} onChange={(event) => setMusicVolume(Number(event.target.value))} /></label>
        <label>{locale === "en" ? "Dialogue" : "Dialoog"} <input type="range" min={0.4} max={1} step={0.05} value={dialogueVolume} onChange={(event) => setDialogueVolume(Number(event.target.value))} /></label>
        <label>{locale === "en" ? "Sound effects" : "Geluidseffecten"} <input type="range" min={0} max={1} step={0.05} value={sfxVolume} onChange={(event) => setSfxVolume(Number(event.target.value))} /></label>
        <button type="button" className="s2-quiet" onClick={() => {
          setMusicEnabled(true);
          setMusicVolume(RECOMMENDED_PREVIEW_BALANCE.musicPreviewVolume);
          setDialogueVolume(RECOMMENDED_PREVIEW_BALANCE.dialogueVolume);
          setSfxVolume(RECOMMENDED_PREVIEW_BALANCE.sfxVolume);
        }}
        >
          {locale === "en" ? "Recommended balance" : "Aanbevolen balans"}
        </button>
        {!burnedInSubtitles ? (
          <label>{locale === "en" ? "Subtitles" : "Ondertiteling"} <input type="checkbox" checked={overlaySubtitles} onChange={(event) => setShowSubtitles(event.target.checked)} /></label>
        ) : null}
      </div>
      {music ? (
        <p className="s2-muted">
          {locale === "en" ? "Selected music" : "Gekozen muziek"}: {music.title} — {music.artist}
          {seconds ? ` · ${seconds}s` : ""}
          {music.source === "tiktok_cml"
            ? locale === "en"
              ? ". Official TikTok preview plays with the picture. Preview volume applies only in Studio and is not stored or baked into the download."
              : ". De officiële TikTok-preview speelt mee met het beeld. Het previewvolume geldt alleen in Studio en wordt niet opgeslagen of in de download gezet."
            : ""}
          {previewVolumeAppliesOnlyInStudio(music.source) && standalonePreview
            ? locale === "en"
              ? " This view uses the mixed standalone music bed."
              : " Deze weergave gebruikt het gemixte zelfstandige muziekbed."
            : ""}
        </p>
      ) : (
        <p className="s2-muted">{locale === "en" ? "No music selected." : "Er is geen muziek gekozen."}</p>
      )}
    </div>
  );
}
