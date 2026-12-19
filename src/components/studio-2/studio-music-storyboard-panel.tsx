"use client";

import { useState } from "react";
import type { MusicStoryboard, MusicStoryboardScene } from "@/lib/studio-music-storyboard";
import { analyzeSelectedMusic } from "@/lib/studio-music-analysis";
import type { SelectedMusic } from "@/lib/studio-selected-music";
import { alternativeMusicAdvice } from "@/lib/studio-music-rights";

const PLATFORM_OPTIONS = ["tiktok", "instagram", "facebook", "youtube"] as const;

export function StudioMusicStoryboardPanel({
  music,
  storyboard,
  variants,
  en,
  onChange,
  onSave,
}: {
  music: SelectedMusic;
  storyboard: MusicStoryboard;
  variants?: Array<{ id: string; title: string; script: string[] }>;
  en: boolean;
  onChange: (next: MusicStoryboard) => void;
  onSave?: () => void;
}) {
  const analysis = analyzeSelectedMusic(music, en ? "en" : "nl");
  const [markerSeconds, setMarkerSeconds] = useState("");
  const [markerLabel, setMarkerLabel] = useState("");
  const platforms = storyboard.platforms.length > 0 ? storyboard.platforms : ["tiktok"];

  function updateScene(id: string, patch: Partial<MusicStoryboardScene>) {
    onChange({
      ...storyboard,
      scenes: storyboard.scenes.map((scene) => (scene.id === id ? { ...scene, ...patch } : scene)),
    });
  }

  function togglePlatform(platform: string) {
    const next = platforms.includes(platform) ? platforms.filter((item) => item !== platform) : [...platforms, platform];
    onChange({
      ...storyboard,
      platforms: next.length > 0 ? next : ["tiktok"],
      alternativeMusic: alternativeMusicAdvice(music.source, next.length > 0 ? next : ["tiktok"], en ? "en" : "nl"),
    });
  }

  return (
    <section className="s2-stack">
      <h2>{en ? "Storyboard" : "Storyboard"}</h2>
      <p>{storyboard.durationNote}</p>
      <p className="s2-muted">{storyboard.analysisNote}</p>
      {storyboard.pictureReuseNote ? <p>{storyboard.pictureReuseNote}</p> : null}
      <ul>
        {analysis.facts.map((fact) => (
          <li key={fact.id}>
            {fact.label}: {fact.value ?? (en ? "unknown" : "onbekend")} · {fact.kind}
          </li>
        ))}
      </ul>
      <fieldset className="s2-stack">
        <legend>{en ? "Publication platforms" : "Publicatieplatformen"}</legend>
        {PLATFORM_OPTIONS.map((platform) => (
          <label key={platform}>
            <input type="checkbox" checked={platforms.includes(platform)} onChange={() => togglePlatform(platform)} />
            {` ${platform}`}
          </label>
        ))}
      </fieldset>
      {storyboard.alternativeMusic ? <p>{storyboard.alternativeMusic}</p> : null}
      <ol>
        {storyboard.scenes.map((scene) => (
          <li key={scene.id} className="s2-stack">
            <strong>{scene.start.toFixed(1)}–{scene.end.toFixed(1)}s</strong>
            <label className="s2-field"><span>{en ? "Camera" : "Camera"}</span><input value={scene.camera} onChange={(event) => updateScene(scene.id, { camera: event.target.value })} /></label>
            <label className="s2-field"><span>{en ? "Movement" : "Beweging"}</span><input value={scene.cameraMove} onChange={(event) => updateScene(scene.id, { cameraMove: event.target.value })} /></label>
            <label className="s2-field"><span>{en ? "Environment" : "Omgeving"}</span><input value={scene.environment} onChange={(event) => updateScene(scene.id, { environment: event.target.value })} /></label>
            <label className="s2-field"><span>{en ? "Action" : "Handeling"}</span><input value={scene.action} onChange={(event) => updateScene(scene.id, { action: event.target.value })} /></label>
            <label className="s2-field"><span>{en ? "Expression" : "Uitdrukking"}</span><input value={scene.expression} onChange={(event) => updateScene(scene.id, { expression: event.target.value })} /></label>
            <label className="s2-field"><span>{en ? "Emotion" : "Emotie"}</span><input value={scene.emotion} onChange={(event) => updateScene(scene.id, { emotion: event.target.value })} /></label>
            <label className="s2-field"><span>{en ? "Dialogue" : "Dialoog"}</span><input value={scene.dialogue ?? ""} onChange={(event) => updateScene(scene.id, { dialogue: event.target.value || null, subtitle: event.target.value || null })} /></label>
            <label className="s2-field"><span>{en ? "Sound effect" : "Geluidseffect"}</span><input value={scene.sfx ?? ""} onChange={(event) => updateScene(scene.id, { sfx: event.target.value || null })} /></label>
            <label className="s2-field"><span>{en ? "Product" : "Product"}</span><input value={scene.productPlacement ?? ""} onChange={(event) => updateScene(scene.id, { productPlacement: event.target.value || null })} /></label>
            <label className="s2-field"><span>{en ? "Music cue" : "Muzikaal aanknopingspunt"}</span><input value={scene.musicCue} onChange={(event) => updateScene(scene.id, { musicCue: event.target.value })} /></label>
            <label className="s2-field"><span>{en ? "Transition" : "Overgang"}</span><input value={scene.transition} onChange={(event) => updateScene(scene.id, { transition: event.target.value })} /></label>
            <p className="s2-muted">{scene.characters.join(", ")}</p>
          </li>
        ))}
      </ol>
      <div className="s2-stack">
        <h3>{en ? "Manual music markers" : "Handmatige muziekmarkeringen"}</h3>
        <p className="s2-muted">{en ? "BPM and beat times stay unknown. Mark accents yourself if you hear them in the preview." : "BPM en beat-tijden blijven onbekend. Markeer accenten zelf als je ze in de preview hoort."}</p>
        <label className="s2-field"><span>{en ? "Seconds" : "Seconden"}</span><input value={markerSeconds} onChange={(event) => setMarkerSeconds(event.target.value)} /></label>
        <label className="s2-field"><span>{en ? "Label" : "Label"}</span><input value={markerLabel} onChange={(event) => setMarkerLabel(event.target.value)} /></label>
        <button type="button" className="s2-quiet" onClick={() => {
          const seconds = Number(markerSeconds);
          if (!Number.isFinite(seconds) || seconds < 0) return;
          onChange({
            ...storyboard,
            manualMarkers: [...storyboard.manualMarkers, { seconds, label: markerLabel.trim() || (en ? "Accent" : "Accent") }],
          });
          setMarkerSeconds("");
          setMarkerLabel("");
        }}>{en ? "Add marker" : "Markering toevoegen"}</button>
        <ul>{storyboard.manualMarkers.map((marker) => <li key={`${marker.seconds}-${marker.label}`}>{marker.seconds}s · {marker.label}</li>)}</ul>
      </div>
      <p>{storyboard.customerPriceNote}</p>
      <ul>
        {storyboard.costs.map((line) => (
          <li key={line.id}>{line.action}: {line.status}{line.hc != null ? ` · ${line.hc} HC` : ""}</li>
        ))}
      </ul>
      {variants?.length ? (
        <div className="s2-stack">
          <h3>{variants.length === 1 ? (en ? "Approved script" : "Goedgekeurd script") : (en ? "Comic variants" : "Komische varianten")}</h3>
          {variants.map((variant) => (
            <article key={variant.id}>
              <strong>{variant.title}</strong>
              <ul>{variant.script.map((line) => <li key={line}>{line}</li>)}</ul>
              {variants.length > 1 ? (
                <button type="button" className="s2-quiet" onClick={() => onChange({
                  ...storyboard,
                  scenes: storyboard.scenes.map((scene, index) => ({
                    ...scene,
                    dialogue: variant.script[index] ?? scene.dialogue,
                    subtitle: variant.script[index] ?? scene.subtitle,
                  })),
                })}>{en ? "Use this variant" : "Gebruik deze variant"}</button>
              ) : null}
            </article>
          ))}
        </div>
      ) : null}
      {onSave ? <button type="button" className="s2-primary" onClick={onSave}>{en ? "Save storyboard" : "Storyboard bewaren"}</button> : null}
    </section>
  );
}
