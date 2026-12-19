"use client";

import { useRef } from "react";

const MEDIA = "/api/studio/acceptance-media";

const PRIMARY = [
  { title: "Originele tuinvideo", name: "f4j-cheff-source.mp4", kind: "video" },
  { title: "Genormaliseerde tuinvideo, 25 fps", name: "f4k-normalized.mp4", kind: "video" },
  { title: "Sync-uitvoer", name: "f4k-sync.mp4", kind: "video" },
  { title: "Genormaliseerd naast de uitvoer", name: "f4k-side.mp4", kind: "video", wide: true },
  { title: "Vergrote CHEFF-vergelijking", name: "f4k-cheff.mp4", kind: "video", wide: true },
  { title: "Vergrote Rasta-vergelijking", name: "f4k-rasta.mp4", kind: "video", wide: true },
  { title: "Vertraagde vergelijking, kwart snelheid", name: "f4k-slow.mp4", kind: "video", wide: true },
  { title: "Portretdialoog naast de uitvoer", name: "f4k-portrait.mp4", kind: "video", wide: true },
  { title: "Verkorte comedy", name: "f4g-intro-a.mp4", kind: "video" },
  { title: "Originele tuinbeweging", name: "motion.mp4", kind: "video" },
  { title: "Gereedstaande CHEFF-test, nog niet verstuurd", name: "f4j-cheff-source.mp4", kind: "video" },
  { title: "Timingvoorbeeld met bestaande audio. Geen lipsync.", name: "f4j-timing.mp4", kind: "video" },
  { title: "Bestaande CHEFF-stem", name: "f4j-cheff-audio.mp3", kind: "audio" },
  { title: "CHEFF-kader op de test", name: "f4j-cheff-box.mp4", kind: "video" },
  { title: "Beide identiteiten op de test", name: "f4j-both-tracks.mp4", kind: "video" },
  { title: "Luisterbescherming op de test. Geen lipsync.", name: "f4j-listener.mp4", kind: "video" },
  { title: "Bestaande CHEFF-lipsync, referentie", name: "f4g-cheff-reference.mp4", kind: "video" },
  { title: "Bestaande Rasta-lipsync, referentie", name: "f4g-rasta-reference.mp4", kind: "video" },
  { title: "Omgekeerde test, Rasta, nog niet verstuurd", name: "f4j-rasta-timing.mp4", kind: "video" },
] as const;

const CLIPS = [
  { title: "Montage v2, ongewijzigd", name: "montage-v2.mp4", kind: "video" },
  { title: "Herstelde beweging, 8 seconden", name: "motion.mp4", kind: "video" },
  { title: "Opening naast elkaar", name: "opening-compare.mp4", kind: "video" },
  { title: "Montage v3, kandidaat", name: "montage-v3.mp4", kind: "video" },
  { title: "Bestaande Rasta-lipsync, referentie", name: "f4g-rasta-reference.mp4", kind: "video" },
  { title: "Bestaande CHEFF-lipsync, referentie", name: "f4g-cheff-reference.mp4", kind: "video" },
  { title: "Teruggewonnen monden Rasta", name: "f4g-rasta-sheet.png", kind: "image" },
  { title: "Teruggewonnen monden CHEFF", name: "f4g-cheff-sheet.png", kind: "image" },
  { title: "Eerder afgekeurd: teruggeplakte mond Rasta", name: "f4g-rasta-local.mp4", kind: "video" },
  { title: "Eerder afgekeurd: teruggeplakte mond CHEFF", name: "f4g-cheff-local.mp4", kind: "video" },
  { title: "Rasta naast elkaar", name: "f4g-rasta-compare.mp4", kind: "video" },
  { title: "CHEFF naast elkaar", name: "f4g-cheff-compare.mp4", kind: "video" },
  { title: "CHEFF met een andere bestaande zin, experimenteel", name: "f4g-cheff-other.mp4", kind: "video" },
  { title: "Korte intro, variant A", name: "f4g-intro-a.mp4", kind: "video" },
  { title: "Gezichtsvolging, beide personages", name: "f4h-tracks.mp4", kind: "video" },
  { title: "Rasta, gevolgd gezicht", name: "f4h-rasta-track.mp4", kind: "video" },
  { title: "CHEFF, gevolgd gezicht", name: "f4h-cheff-track.mp4", kind: "video" },
  { title: "Ongewijzigde terugplaatsing", name: "f4h-roundtrip.mp4", kind: "video" },
  { title: "Technische proef: alleen de spreker kleurt mee", name: "f4i-speaker-mask.mp4", kind: "video" },
  { title: "Origineel stilstaand", name: "f4a-original-still.png", kind: "image" },
  { title: "Afgekeurd: samengedrukte mond", name: "f4a-closed-still.png", kind: "image" },
  { title: "Afgekeurd: latere compressie", name: "f4b-closed-still.png", kind: "image" },
  { title: "Originele beweging", name: "f4a-original.mp4", kind: "video" },
  { title: "Afgekeurd: gesloten beweging", name: "f4a-closed.mp4", kind: "video" },
  { title: "Afgekeurd: latere gesloten beweging", name: "f4b-closed.mp4", kind: "video" },
  { title: "Afgekeurd: kaak", name: "f4a-jaw.mp4", kind: "video" },
  { title: "Afgekeurd: latere kaak", name: "f4b-jaw.mp4", kind: "video" },
  { title: "Afgekeurd: wangen", name: "f4b-cheeks.mp4", kind: "video" },
  { title: "Naast elkaar, afgekeurd", name: "f4a-compare.mp4", kind: "video" },
  { title: "Afgekeurde versies naast elkaar", name: "f4b-compare.mp4", kind: "video" },
  { title: "Vertraagd, afgekeurd", name: "f4a-slow.mp4", kind: "video" },
  { title: "Vertraagd, latere afkeuring", name: "f4b-slow.mp4", kind: "video" },
  { title: "Spraak op afgekeurde kaak", name: "f4a-speech.mp4", kind: "video" },
  { title: "Spraak op latere afkeuring", name: "f4b-speech.mp4", kind: "video" },
  { title: "Afgekeurd overzicht", name: "f4b-shapes.png", kind: "image" },
  { title: "Rasta, ongewijzigd", name: "slice-rasta.mp4", kind: "video" },
] as const;

function href(name: string) {
  return `${MEDIA}/${name}`;
}

export function FacialAcceptanceCompare() {
  const previous = useRef<HTMLVideoElement>(null);
  const latest = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  function both(action: "play" | "pause" | "slow" | "quarter" | "step") {
    const clips = [previous.current, latest.current];
    for (const clip of clips) {
      if (!clip) continue;
      if (action === "slow") clip.playbackRate = 0.5;
      if (action === "quarter") clip.playbackRate = 0.25;
      if (action === "play") {
        clip.playbackRate = clip.playbackRate || 1;
        void clip.play();
      }
      if (action === "pause") clip.pause();
      if (action === "step") {
        clip.pause();
        clip.currentTime = Math.min(clip.duration || 0, clip.currentTime + 1 / 24);
      }
    }
  }

  return (
    <div className="space-y-6">
      <div ref={stage} className="grid gap-4 md:grid-cols-2">
        <figure className="space-y-2">
          <video ref={previous} className="aspect-[782/1174] w-full rounded-xl bg-black object-contain" controls playsInline preload="metadata" src={href("f4k-normalized.mp4")} />
          <figcaption className="text-sm">Genormaliseerde bron. Dit bestand is naar Sync gegaan.</figcaption>
        </figure>
        <figure className="space-y-2">
          <video ref={latest} className="aspect-[782/1174] w-full rounded-xl bg-black object-contain" controls playsInline preload="metadata" src={href("f4k-sync.mp4")} />
          <figcaption className="text-sm">Sync-uitvoer, met de bestaande Victor-opname.</figcaption>
        </figure>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded-lg border border-zinc-300 px-3 py-2 text-sm" onClick={() => both("play")}>Afspelen</button>
        <button type="button" className="rounded-lg border border-zinc-300 px-3 py-2 text-sm" onClick={() => both("pause")}>Pauze</button>
        <button type="button" className="rounded-lg border border-zinc-300 px-3 py-2 text-sm" onClick={() => both("slow")}>Langzaam</button>
        <button type="button" className="rounded-lg border border-zinc-300 px-3 py-2 text-sm" onClick={() => both("quarter")}>Kwart snelheid</button>
        <button type="button" className="rounded-lg border border-zinc-300 px-3 py-2 text-sm" onClick={() => both("step")}>Volgend frame</button>
        <button type="button" className="rounded-lg border border-zinc-300 px-3 py-2 text-sm" onClick={() => void stage.current?.requestFullscreen()}>Volledig scherm</button>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {PRIMARY.map((clip) => (
          <figure key={clip.name} className="space-y-2">
            {clip.kind === "audio" ? (
              <audio className="w-full" controls preload="metadata" src={href(clip.name)} />
            ) : (
              <video className={`${"wide" in clip && clip.wide ? "aspect-video" : "aspect-[782/1174]"} w-full rounded-xl bg-black object-contain`} controls playsInline preload="metadata" src={href(clip.name)} />
            )}
            <figcaption className="text-sm">{clip.title}</figcaption>
            <a className="inline-block text-sm underline" href={href(clip.name)} download={clip.name}>Download</a>
          </figure>
        ))}
      </div>
      <details className="rounded-xl border border-zinc-200 p-4">
        <summary className="cursor-pointer text-sm font-medium">Eerder onderzoek</summary>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {CLIPS.map((clip) => (
            <figure key={clip.name} className="space-y-2">
              {clip.kind === "image" ? (
                <img className="w-full rounded-xl bg-zinc-100" alt={clip.title} src={href(clip.name)} />
              ) : (
                <video className="w-full rounded-xl bg-black" controls playsInline preload="metadata" src={href(clip.name)} />
              )}
              <figcaption className="text-sm">{clip.title}</figcaption>
              <a className="inline-block text-sm underline" href={href(clip.name)} download={clip.name}>Download</a>
            </figure>
          ))}
        </div>
      </details>
    </div>
  );
}
