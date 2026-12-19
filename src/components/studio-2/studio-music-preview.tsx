"use client";

import { useMemo, useState } from "react";
import { clipSeconds, type SelectedMusic } from "@/lib/studio-selected-music";
import { musicRightsFor } from "@/lib/studio-music-rights";
import type { MusicStoryboard } from "@/lib/studio-music-storyboard";

export function StudioMusicPreview({
  music,
  storyboard,
  en,
}: {
  music: SelectedMusic;
  storyboard: MusicStoryboard;
  en: boolean;
}) {
  const rights = musicRightsFor(music.source);
  const seconds = clipSeconds(music) ?? storyboard.seconds;
  const [musicVolume, setMusicVolume] = useState(rights.editAllowed ? 0.7 : 1);
  const [dialogueVolume, setDialogueVolume] = useState(1);
  const [sfxVolume, setSfxVolume] = useState(0.8);
  const [ambienceVolume, setAmbienceVolume] = useState(0.5);
  const [duck, setDuck] = useState(rights.editAllowed);
  const [fadeIn, setFadeIn] = useState(rights.editAllowed);
  const [fadeOut, setFadeOut] = useState(rights.editAllowed);
  const [musicStart, setMusicStart] = useState(0);
  const [comicSilence, setComicSilence] = useState(false);
  const layers = useMemo(() => ([
    { id: "dialogue", label: en ? "Dialogue" : "Dialoog", value: dialogueVolume, set: setDialogueVolume },
    { id: "ambience", label: en ? "Ambience" : "Omgevingsgeluid", value: ambienceVolume, set: setAmbienceVolume },
    { id: "sfx", label: en ? "Sound effects" : "Geluidseffecten", value: sfxVolume, set: setSfxVolume },
    { id: "music", label: en ? "Music" : "Muziek", value: musicVolume, set: setMusicVolume },
  ]), [ambienceVolume, dialogueVolume, en, musicVolume, sfxVolume]);

  return (
    <section className="s2-stack">
      <h2>{en ? "Preview" : "Preview"}</h2>
      <p className="s2-muted">
        {en
          ? `Picture, dialogue, effects and music stay on separate layers. Length ${seconds}s.`
          : `Beeld, dialoog, effecten en muziek blijven aparte lagen. Lengte ${seconds}s.`}
      </p>
      {storyboard.scenes.map((scene) => (
        <article key={scene.id} className="s2-stack">
          <strong>{scene.start.toFixed(1)}–{scene.end.toFixed(1)}s</strong>
          <span>{scene.action}</span>
        </article>
      ))}
      {layers.map((layer) => (
        <label key={layer.id} className="s2-field">
          <span>{layer.label}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={layer.value}
            disabled={layer.id === "music" && !rights.editAllowed}
            onChange={(event) => layer.set(Number(event.target.value))}
          />
        </label>
      ))}
      {rights.editAllowed ? (
        <>
          <label>
            <input type="checkbox" checked={duck} onChange={(event) => setDuck(event.target.checked)} />
            {en ? " Lower music during speech" : " Muziek zachter tijdens gesprek"}
          </label>
          <label>
            <input type="checkbox" checked={fadeIn} onChange={(event) => setFadeIn(event.target.checked)} />
            {en ? " Fade in" : " Fade-in"}
          </label>
          <label>
            <input type="checkbox" checked={fadeOut} onChange={(event) => setFadeOut(event.target.checked)} />
            {en ? " Fade out" : " Fade-out"}
          </label>
          <label className="s2-field">
            <span>{en ? "Music start (seconds)" : "Muziekstart (seconden)"}</span>
            <input type="number" min={0} max={seconds} value={musicStart} onChange={(event) => setMusicStart(Number(event.target.value) || 0)} />
          </label>
          <label>
            <input type="checkbox" checked={comicSilence} onChange={(event) => setComicSilence(event.target.checked)} />
            {en ? " Comic silence" : " Komische stilte"}
          </label>
        </>
      ) : (
        <p className="s2-muted">
          {en
            ? "TikTok preview uses the official clip. Direct Post only receives the song clip id. Volume, fades and exact beat sync are not promised."
            : "De TikTok-preview gebruikt het officiële fragment. Direct Post krijgt alleen het songclip-id. Volume, fades en exacte beat-sync worden niet beloofd."}
        </p>
      )}
      {music.previewUrl ? <audio src={music.previewUrl} controls preload="none" /> : null}
    </section>
  );
}
