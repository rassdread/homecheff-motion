"use client";

import { useEffect, useRef, useState } from "react";

export type PreviewBeat = {
  id: string;
  title: string;
  start: number;
  end: number;
  spoken: string;
  image: string | null;
  fallback: string | null;
  temporary: boolean;
  endcard?: boolean;
  aspect?: "9:16" | "16:9" | "1:1" | "4:5" | "2:3";
};

const FRAME_ASPECT: Record<NonNullable<PreviewBeat["aspect"]>, string> = {
  "9:16": "9 / 16",
  "16:9": "16 / 9",
  "1:1": "1 / 1",
  "4:5": "4 / 5",
  "2:3": "2 / 3",
};

const LOGO = "/api/studio/library/media/cmxs0o6xq000gdh5mdzyrf6gk";

export const LAMP_PREVIEW_BEATS: PreviewBeat[] = [
  { id: "water", title: "Rasta geeft water", start: 0, end: 1.5, spoken: "", image: "/api/studio/approved-opening?file=opening.png", fallback: "/api/studio/gemini-opening?file=scene.png", temporary: false, aspect: "9:16" },
  { id: "heels", title: "De hakken komen dichterbij", start: 1.5, end: 3.2, spoken: "", image: "/api/studio/approved-opening?file=opening.png", fallback: "/api/studio/gemini-opening?file=scene.png", temporary: false, aspect: "9:16" },
  { id: "can", title: "Rasta stopt en draait de gieter rechtop", start: 3.2, end: 4.6, spoken: "", image: "/api/studio/approved-opening?file=opening.png", fallback: "/api/studio/gemini-opening?file=scene.png", temporary: false, aspect: "9:16" },
  { id: "boots", title: "Hoofden naar het pad, DESIGNER nog buiten beeld", start: 4.6, end: 5.6, spoken: "", image: "/api/studio/approved-opening?file=opening.png", fallback: "/api/studio/gemini-opening?file=scene.png", temporary: false, aspect: "9:16" },
  { id: "hello", title: "DESIGNER komt over het pad", start: 5.6, end: 9.08, spoken: "Hé Rasta…", image: "/api/studio/customer-image-order?result=scene-garden-meet-final", fallback: "/api/studio/customer-image-order?result=scene-garden-meet", temporary: true },
  { id: "talk", title: "Het gesprek", start: 9.08, end: 14.61, spoken: "Een stuk of twintig van die lampen.", image: "/api/studio/customer-image-order?result=scene-garden-meet-final", fallback: "/api/studio/customer-image-order?result=scene-garden-meet", temporary: false },
  { id: "twenty", title: "TWINTIG", start: 14.61, end: 18.05, spoken: "TWINTIG?! Brother, ik mag er maar vijf!", image: "/api/studio/customer-image-order?result=scene-garden-meet-final", fallback: "/api/studio/customer-image-order?result=scene-garden-meet", temporary: false },
  { id: "wire", title: "Ze heeft er net een gedraaid", start: 18.05, end: 22.28, spoken: "En ik draai ze allemaal zelf… heb er nét nog eentje gedraaid.", image: "/api/studio/customer-image-order?result=scene-garden-meet-final", fallback: "/api/studio/customer-image-order?result=DESIGNER", temporary: false },
  { id: "also", title: "Rasta kan ook draaien", start: 22.28, end: 25.35, spoken: "Ja, maar ik kan óók zelf draaien, hoor!", image: "/api/studio/customer-image-order?result=scene-garden-meet-final", fallback: "/api/studio/customer-image-order?result=scene-garden-meet", temporary: false },
  { id: "cheff", title: "Mon dieu", start: 25.35, end: 27.76, spoken: "Mon dieu… laat maar zien die boompjes dan!", image: "/api/studio/customer-image-order?result=scene-garden-meet-final", fallback: "/api/studio/customer-image-order?result=cheff-original", temporary: false },
  { id: "come", title: "Loop maar mee", start: 27.76, end: 29.71, spoken: "Kom… loop maar mee.", image: "/api/studio/customer-image-order?result=scene-garden-meet-final", fallback: "/api/studio/customer-image-order?result=DESIGNER", temporary: false },
  { id: "reveal", title: "De boompjes", start: 29.71, end: 30.5, spoken: "", image: "/api/studio/customer-image-order?result=scene-atelier", fallback: null, temporary: false },
  { id: "purple", title: "Het paarse boompje", start: 30.5, end: 31.0, spoken: "Dus als ik er ook zo'n strikje om doe…", image: "/api/studio/customer-image-order?result=scene-purple-closeup", fallback: "/api/studio/customer-image-order?result=scene-atelier-products", temporary: false },
  { id: "bow", title: "Het strikje", start: 31.0, end: 32.18, spoken: "Dus als ik er ook zo'n strikje om doe…", image: "/api/studio/customer-image-order?result=scene-bow-detail", fallback: "/api/studio/customer-image-order?result=scene-purple-closeup", temporary: false },
  { id: "punch", title: "Sergio", start: 32.18, end: 34.66, spoken: "Nee, broer… gaan we niet doen.", image: "/api/studio/customer-image-order?result=scene-atelier-group", fallback: "/api/studio/customer-image-order?result=Sergio", temporary: false },
  { id: "silence", title: "Stilte", start: 34.66, end: 36.16, spoken: "", image: "/api/studio/customer-image-order?result=scene-group-products", fallback: "/api/studio/customer-image-order?result=scene-atelier-group", temporary: false, endcard: true },
  { id: "brand", title: "Merkafsluiting", start: 36.16, end: 44.7, spoken: "Zelf gekookt, gemaakt of gekweekt? Bij HomeCheff vind je het.", image: "/api/studio/customer-image-order?result=scene-group-products", fallback: "/api/studio/customer-image-order?result=Sergio", temporary: false, endcard: true },
  { id: "group", title: "Eindpose", start: 44.7, end: 46.19, spoken: "", image: "/api/studio/customer-image-order?result=scene-group-products", fallback: null, temporary: false, endcard: true },
];

function clock(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = Math.floor(safe % 60);
  return `${minutes}:${rest.toString().padStart(2, "0")}`;
}

export function StoryboardPlayer(props: {
  beats: PreviewBeat[];
  src: string;
  title: string;
  onPropose?: (beat: PreviewBeat) => void;
  layers?: { src: string; x: number; h: number; opacity: number }[];
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(46.19);
  const [playing, setPlaying] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [muted, setMuted] = useState(false);
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const beat = [...props.beats].reverse().find((item) => time >= item.start && time < item.end)
    ?? [...props.beats].reverse().find((item) => time >= item.start)
    ?? props.beats[0];
  const image = beat && broken[beat.id] ? beat.fallback : beat?.image;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setTime(audio.currentTime);
    const onMeta = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 46.19);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
    };
  }, [props.src]);

  function seek(next: number) {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(0, Math.min(duration, next));
    setTime(audio.currentTime);
  }

  function pauseOtherMedia(current: HTMLMediaElement) {
    document.querySelectorAll("audio, video").forEach((node) => {
      if (node !== current && node instanceof HTMLMediaElement) node.pause();
    });
  }

  return (
    <div>
      <h2>{props.title}</h2>
      <p>Stilstaande beelden op de echte audio. Dit is nog geen animatie.</p>
      <div style={{ background: "#111", display: "grid", justifyItems: "center" }}>
        <div ref={frameRef} style={{ position: "relative", width: "min(100%, 420px)", aspectRatio: FRAME_ASPECT[beat?.aspect ?? "2:3"], background: "#1c1915", overflow: "hidden" }}>
          {image ? (
            <img src={image} alt={beat?.title ?? ""} style={{ width: "100%", height: "100%", objectFit: "contain" }} onError={() => beat && setBroken((current) => ({ ...current, [beat.id]: true }))} />
          ) : null}
          {beat?.id === "reveal" ? (props.layers ?? []).map((layer) => (
            <img key={layer.src} src={layer.src} alt="" style={{ position: "absolute", left: `${layer.x * 100}%`, bottom: "30%", height: `${layer.h * 100}%`, width: "auto", opacity: layer.opacity, transform: "translateX(-50%)", filter: "drop-shadow(0 8px 6px rgba(40,24,10,0.35))" }} />
          )) : null}
          {!image ? (
            <p style={{ color: "#f4efe6" }}>{beat?.temporary ? "Tijdelijke aanduiding. Dit beeld is nog niet gemaakt." : beat?.title}</p>
          ) : null}
          <p style={{ position: "absolute", top: 10, left: 10, margin: 0, color: "#fff", fontSize: 11, background: "rgba(0,0,0,0.55)", padding: "3px 6px" }}>Gemaakt met HomeCheff Studio</p>
          {captions && beat?.spoken ? (
            <p style={{ position: "absolute", left: 12, right: 12, bottom: 12, margin: 0, textAlign: "center", color: "#fff", background: "rgba(0,0,0,0.55)", padding: "6px 10px" }}>{beat.spoken}</p>
          ) : null}
          {beat?.endcard ? (
            <div style={{ position: "absolute", left: 0, right: 0, top: 0, padding: "28px 16px 64px", textAlign: "center", color: "#fff", background: "linear-gradient(to bottom, rgba(12,10,8,0.78), rgba(12,10,8,0.28) 70%, rgba(12,10,8,0))" }}>
              <img src={LOGO} alt="HomeCheff" style={{ height: 64, objectFit: "contain", background: "#fff", padding: 4, borderRadius: 8 }} />
              <p style={{ margin: "6px 0", fontSize: 18 }}>(bijna) alles uit eigen tuin</p>
              <p style={{ margin: "4px 0", fontSize: 15 }}>Zelf gekookt. Zelf gemaakt. Zelf gekweekt.</p>
              <p style={{ margin: "4px 0", fontSize: 13 }}>CHEFF · DESIGNER · GROWN</p>
              <p style={{ margin: "4px 0", fontSize: 14 }}>homecheff.eu</p>
              <p style={{ margin: "4px 0", fontSize: 14 }}>Maak je eigen video op studio.homecheff.eu</p>
            </div>
          ) : null}
        </div>
      </div>
      <p>{beat ? `${beat.title}${beat.temporary ? " · tijdelijk beeld" : ""}` : ""}</p>
      <p>{`${clock(time)} / ${clock(duration)}`}</p>
      <audio
        ref={audioRef}
        src={props.src}
        preload="metadata"
        muted={muted}
        onPlay={(event) => pauseOtherMedia(event.currentTarget)}
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button type="button" onClick={() => {
          const audio = audioRef.current;
          if (!audio) return;
          if (playing) audio.pause();
          else {
            pauseOtherMedia(audio);
            void audio.play();
          }
        }}>{playing ? "Pauze" : "Afspelen"}</button>
        <button type="button" onClick={() => { audioRef.current?.pause(); seek(0); }}>Stoppen</button>
        <button type="button" onClick={() => seek(time - 5)}>Terug</button>
        <button type="button" onClick={() => seek(time + 5)}>Vooruit</button>
        <button type="button" onClick={() => setCaptions((value) => !value)}>{captions ? "Ondertiteling uit" : "Ondertiteling aan"}</button>
        <button type="button" onClick={() => setMuted((value) => !value)}>{muted ? "Geluid aan" : "Geluid uit"}</button>
        <button type="button" onClick={() => void frameRef.current?.requestFullscreen?.()}>Volledig scherm</button>
        {beat && props.onPropose ? <button type="button" onClick={() => props.onPropose?.(beat)}>Wijziging voorstellen</button> : null}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
        {props.beats.filter((item, index, list) => list.findIndex((candidate) => candidate.title === item.title) === index).map((item) => (
          <button key={item.id} type="button" onClick={() => seek(item.start)}>{item.title}</button>
        ))}
      </div>
    </div>
  );
}
