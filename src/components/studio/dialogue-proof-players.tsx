"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { VideoPreview } from "@/components/ui/video-preview";

type ProofStatus = {
  proofPlaybackReady?: boolean;
  proofCompactReady?: boolean;
  proofCompactPauseSeconds?: number | null;
  proofCompactDurationSeconds?: number | null;
  pronunciationReady?: boolean;
  proofVerdict?: "rejected" | null;
  proofVerdictReason?: string | null;
  proofCheffIsolateReady?: boolean;
  proofCheffLipsyncReady?: boolean;
  proofCheffRestoreReady?: boolean;
  proofCheffMouthReady?: boolean;
  proofCheffCompareReady?: boolean;
  proofSlicesReady?: { cheff?: boolean };
  proofViduCheffReady?: boolean;
  proofSync3Ready?: boolean;
  proofSync3SourceReady?: boolean;
  proofSync3FrameReady?: boolean;
  proofSync3BoxReady?: boolean;
  proofSync3MouthCompareReady?: boolean;
  proofSync3BoxMouthVerified?: false;
  proofSync3BoxControlReady?: boolean;
  proofSync3BoxStatus?: string | null;
  proofSync3BoxError?: string | null;
  speakerFaceReady?: boolean;
  speakerFaceWidth?: number | null;
  speakerFaceHeight?: number | null;
  speakerFaceSource?: string | null;
};

function SourceWithVoice(props: { projectId: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  function follow(action: "play" | "pause" | "seek") {
    const video = videoRef.current;
    const audio = audioRef.current;
    if (!video || !audio) return;
    if (action === "seek") audio.currentTime = video.currentTime;
    if (action === "play") void audio.play();
    if (action === "pause") audio.pause();
  }
  return (
    <figure className="space-y-2">
      <video
        ref={videoRef}
        className="w-full rounded-xl bg-black"
        controls
        playsInline
        preload="metadata"
        src={media(props.projectId, "proof-slice-cheff")}
        onPlay={() => follow("play")}
        onPause={() => follow("pause")}
        onSeeked={() => follow("seek")}
      />
      <audio ref={audioRef} preload="metadata" src={media(props.projectId, "pronunciation")} />
      <figcaption className="text-sm text-zinc-600">A. Oorspronkelijke beweging, met de bestaande punchline.</figcaption>
      <a className="inline-block rounded-lg border border-zinc-300 px-3 py-2 text-sm" href={media(props.projectId, "proof-slice-cheff", true)}>Bron downloaden</a>
    </figure>
  );
}

function FaceCorrection(props: { projectId: string; width: number; height: number; children: ReactNode }) {
  const [armed, setArmed] = useState(false);
  const [note, setNote] = useState("");
  async function choose(event: MouseEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.round(((event.clientX - rect.left) / rect.width) * props.width);
    const y = Math.round(((event.clientY - rect.top) / rect.height) * props.height);
    const res = await fetch("/api/studio/orchestrator/generative-production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: props.projectId, directedDialogue: "correct-speaker-face", point: [x, y] }),
    });
    const body = (await res.json().catch(() => ({}))) as { code?: string };
    setNote(res.ok ? "Het voorstel is verschoven. Er start geen nieuwe generatie." : body.code ?? "Mislukt");
    setArmed(false);
  }
  return (
    <div className="space-y-2">
      <div className="relative">
        {props.children}
        {armed ? <button type="button" aria-label="Gezicht aanwijzen" className="absolute inset-0 z-10 cursor-crosshair bg-transparent" onClick={choose} /> : null}
      </div>
      <button type="button" className="rounded-lg border border-zinc-300 px-3 py-2 text-sm" onClick={() => setArmed((value) => !value)}>
        {armed ? "Klik op CHEFFs gezicht" : "Gezicht corrigeren"}
      </button>
      {note ? <p className="text-sm text-zinc-600">{note}</p> : null}
    </div>
  );
}

function SlowPlayback() {
  const [slow, setSlow] = useState(false);
  return (
    <button
      type="button"
      className="rounded-lg border border-zinc-300 px-3 py-2 text-sm"
      onClick={(event) => {
        const next = !slow;
        setSlow(next);
        event.currentTarget.closest("section")?.querySelectorAll("video").forEach((video) => {
          video.playbackRate = next ? 0.5 : 1;
        });
      }}
    >
      {slow ? "Normale snelheid" : "Langzamer afspelen"}
    </button>
  );
}

function media(projectId: string, kind: string, download = false): string {
  const base = `/api/studio/orchestrator/generative-production?projectId=${encodeURIComponent(projectId)}&directed=${kind}`;
  return download ? `${base}&download=1` : base;
}

/**
 * The existing project player, for the dialogue proof and its shorter montage.
 * Download stays a separate link. Neither file replaces Montage v2.
 */
export function DialogueProofPlayers(props: { projectId: string; collapsed?: boolean }) {
  const [status, setStatus] = useState<ProofStatus | null>(null);

  useEffect(() => {
    let stop = false;
    void (async () => {
      const res = await fetch(
        `/api/studio/orchestrator/generative-production?projectId=${encodeURIComponent(props.projectId)}&directed=status`
      );
      if (!res.ok || stop) return;
      setStatus((await res.json()) as ProofStatus);
    })();
    return () => {
      stop = true;
    };
  }, [props.projectId]);

  if (!status?.proofPlaybackReady && !status?.proofCompactReady) return null;
  const pause = status.proofCompactPauseSeconds ?? 0.85;
  const duration = status.proofCompactDurationSeconds ?? 5.81;

  const research = (
    <section className="space-y-3" data-testid="dialogue-proof-players">
      <h2 className="text-base font-semibold text-zinc-900">Dialoogproef</h2>
      {status.proofVerdict === "rejected" ? (
        <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">
          Inhoudelijk afgekeurd. De lipsync vormt bij CHEFF geen verschillende mondstanden, en in het gezamenlijke shot verandert Rasta’s mond tijdens CHEFFs tekst. De bestanden blijven staan en vervangen Montage v2 niet.
        </p>
      ) : null}
      {status.proofCheffCompareReady ? (
        <figure className="max-w-sm space-y-2">
          <VideoPreview variant="version" controls playsInline preload="metadata" src={media(props.projectId, "proof-cheff-compare")} />
          <figcaption className="text-sm text-zinc-600">
            Dezelfde punchline, 2,40 seconden, gelijke tijd. 0,05–1,03 s eerste zin, 1,03–1,49 s pauze, 1,49–2,17 s tweede zin. B is de uitsnede van A. C houdt één open mond, ook in de pauze. Afgekeurd laat Rasta’s mond veranderen terwijl CHEFFs grijns blijft. D zet C terug en laat Rasta’s bronmond staan. E is in dit venster nog de afgekeurde proef. De audio is niet opnieuw beoordeeld.
          </figcaption>
          <a className="inline-block rounded-lg border border-zinc-300 px-3 py-2 text-sm" href={media(props.projectId, "proof-cheff-compare", true)}>
            Vergelijking downloaden
          </a>
        </figure>
      ) : null}
      {status.proofSync3SourceReady || status.proofViduCheffReady || status.proofSync3Ready || status.proofSync3BoxControlReady || status.proofSlicesReady?.cheff ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-sm font-semibold text-zinc-900">Punchline</h3>
            <SlowPlayback />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {status.proofSync3SourceReady ? (
              <figure className="space-y-2">
                <VideoPreview variant="version" controls playsInline preload="metadata" src={media(props.projectId, "proof-sync3-source")} />
                <figcaption className="text-sm text-zinc-600">A. Oorspronkelijke beweging, met de bestaande punchline.</figcaption>
                <a className="inline-block rounded-lg border border-zinc-300 px-3 py-2 text-sm" href={media(props.projectId, "proof-sync3-source", true)}>Bron downloaden</a>
              </figure>
            ) : status.proofSlicesReady?.cheff && status.pronunciationReady ? (
              <SourceWithVoice projectId={props.projectId} />
            ) : null}
            {status.proofViduCheffReady ? (
              <figure className="space-y-2">
                <VideoPreview variant="version" controls playsInline preload="metadata" src={media(props.projectId, "proof-vidu-cheff")} />
                <figcaption className="text-sm text-zinc-600">B. Afgekeurde Vidu-lipsync van dezelfde passage.</figcaption>
                <a className="inline-block rounded-lg border border-zinc-300 px-3 py-2 text-sm" href={media(props.projectId, "proof-vidu-cheff", true)}>Vidu downloaden</a>
              </figure>
            ) : null}
            {status.proofSync3BoxControlReady ? (
              <figure className="space-y-2">
                <FaceCorrection projectId={props.projectId} width={status.speakerFaceWidth ?? 362} height={status.speakerFaceHeight ?? 520}>
                  <VideoPreview variant="version" controls playsInline preload="metadata" src={media(props.projectId, "proof-sync3-boxes")} />
                </FaceCorrection>
                <figcaption className="text-sm text-zinc-600">C. Controlevideo. Het witte kader volgt CHEFFs gezicht. Dit beeld gaat niet naar Sync.</figcaption>
                <a className="inline-block rounded-lg border border-zinc-300 px-3 py-2 text-sm" href={media(props.projectId, "proof-sync3-boxes", true)}>Controle downloaden</a>
              </figure>
            ) : null}
            {status.proofSync3BoxReady ? (
              <figure className="space-y-2">
                <VideoPreview variant="version" controls playsInline preload="metadata" src={media(props.projectId, "proof-sync3-box")} />
                <figcaption className="text-sm text-zinc-600">D. Sync-3 gaf COMPLETED terug. Dat is geen bewijs van mondanimatie. De mond is niet gecontroleerd als veranderd. De audio is niet beluisterd.</figcaption>
                <a className="inline-block rounded-lg border border-zinc-300 px-3 py-2 text-sm" href={media(props.projectId, "proof-sync3-box", true)}>Sync-3 downloaden</a>
              </figure>
            ) : status.proofSync3BoxError ? (
              <p className="text-sm text-red-800">Sync-3 is afgewezen: {status.proofSync3BoxError}. Er is geen nieuwe aanvraag gestart.</p>
            ) : null}
            {status.proofSync3MouthCompareReady ? (
              <figure className="space-y-2 sm:col-span-2 xl:col-span-4">
                <VideoPreview variant="version" controls playsInline preload="metadata" src={media(props.projectId, "proof-sync3-mouth")} />
                <figcaption className="text-sm text-zinc-600">Vergroting van dezelfde mond. Links de oorspronkelijke glimlach, rechts Sync-3. Beide kanten blijven open.</figcaption>
                <a className="inline-block rounded-lg border border-zinc-300 px-3 py-2 text-sm" href={media(props.projectId, "proof-sync3-mouth", true)}>Vergelijking downloaden</a>
              </figure>
            ) : null}
          </div>
          <p className="text-sm text-zinc-600">Een lokale visemeproef staat hier niet. De bestaande gesloten mond dekt deze open glimlach niet af. Er is geen nieuw beeld gemaakt en geen provider aangeroepen. De audio is niet beluisterd.</p>
        </div>
      ) : null}
      <p className="text-sm text-zinc-600">
        Gekozen Rasta-variant: langere dreadlocks. Korte mouwen en een open shirt wijken nog af van het portret en zijn geen nieuwe standaard. CHEFFs pixelverschil van 0 hoort bij het eerdere tuinbeeld, niet bij zijn portret. In de beweging en na lipsync blijven die kleren, de toppen en CHEFFs open hand zichtbaar.
      </p>
      <p className="text-sm text-zinc-600">Ondertitel: “GROWN, mon ami. Niet blowen!”</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {status.proofPlaybackReady ? (
          <figure className="space-y-2">
            <VideoPreview
              variant="version"
              controls
              playsInline
              preload="metadata"
              src={media(props.projectId, "proof-play")}
            />
            <figcaption className="text-sm text-zinc-600">
              Afgekeurde dialoogproef. Reactiepauze 2,68 seconden. Totale duur 7,64 seconden. Dit vervangt Montage v2 niet.
            </figcaption>
            <a className="inline-block rounded-lg border border-zinc-300 px-3 py-2 text-sm" href={media(props.projectId, "proof-play", true)}>
              Dialoogproef downloaden
            </a>
          </figure>
        ) : null}
        {status.proofCheffMouthReady ? (
          <figure className="space-y-2">
            <VideoPreview variant="version" controls playsInline preload="metadata" src={media(props.projectId, "proof-cheff-mouth")} />
            <figcaption className="text-sm text-zinc-600">
              Buiten de punchline is CHEFFs mond gesloten. Van 5,24 tot 7,46 seconden is dit nog de afgekeurde proef. De audio is niet opnieuw beoordeeld.
            </figcaption>
            <a className="inline-block rounded-lg border border-zinc-300 px-3 py-2 text-sm" href={media(props.projectId, "proof-cheff-mouth", true)}>
              Mondcorrectie downloaden
            </a>
          </figure>
        ) : null}
        {status.proofCompactReady ? (
          <figure className="space-y-2">
            <VideoPreview
              variant="version"
              controls
              playsInline
              preload="metadata"
              src={media(props.projectId, "proof-compact")}
            />
            <figcaption className="text-sm text-zinc-600">
              Afgekeurde compactere montage. Reactiepauze {pause.toFixed(2).replace(".", ",")} seconden. Totale duur {duration.toFixed(2).replace(".", ",")} seconden. Zelfde CHEFF-fout. Geen gekozen winnaar.
            </figcaption>
            <a className="inline-block rounded-lg border border-zinc-300 px-3 py-2 text-sm" href={media(props.projectId, "proof-compact", true)}>
              Compactere montage downloaden
            </a>
          </figure>
        ) : null}
      </div>
      {status.proofCheffIsolateReady || status.proofCheffLipsyncReady || status.proofCheffRestoreReady ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-zinc-900">CHEFF apart, daarna teruggeplaatst</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            {status.proofCheffIsolateReady ? (
              <figure className="space-y-2">
                <VideoPreview variant="version" controls playsInline preload="metadata" src={media(props.projectId, "proof-cheff-isolate")} />
                <figcaption className="text-sm text-zinc-600">Provider-invoer. Alleen CHEFF, zonder Rasta’s gezicht.</figcaption>
              </figure>
            ) : null}
            {status.proofCheffLipsyncReady ? (
              <figure className="space-y-2">
                <VideoPreview variant="version" controls playsInline preload="metadata" src={media(props.projectId, "proof-cheff-lipsync")} />
                <figcaption className="text-sm text-zinc-600">Ruwe lipsync van die uitsnede.</figcaption>
              </figure>
            ) : null}
            {status.proofCheffRestoreReady ? (
              <figure className="space-y-2">
                <VideoPreview variant="version" controls playsInline preload="metadata" src={media(props.projectId, "proof-cheff-restore")} />
                <figcaption className="text-sm text-zinc-600">Teruggeplaatst in het gezamenlijke shot. Beide personages blijven zichtbaar.</figcaption>
                <a className="inline-block rounded-lg border border-zinc-300 px-3 py-2 text-sm" href={media(props.projectId, "proof-cheff-restore", true)}>Herstelde proef downloaden</a>
              </figure>
            ) : null}
          </div>
        </div>
      ) : null}
      {status.pronunciationReady ? (
        <p className="text-sm text-zinc-600">De punchline-opname is de bestaande opname. Er is geen nieuwe stem gemaakt.</p>
      ) : null}
    </section>
  );
  if (!props.collapsed) return research;
  return (
    <details className="mt-6">
      <summary className="cursor-pointer text-sm font-semibold">Geavanceerd</summary>
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-semibold">Onderzoek en vergelijkingen</summary>
        <div className="mt-3">{research}</div>
      </details>
    </details>
  );
}
