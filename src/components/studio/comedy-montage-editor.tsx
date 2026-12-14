"use client";

import { useEffect, useState } from "react";
import type { AnimationProjectDetailResponse } from "@/types/animation-api";

type Montage = NonNullable<AnimationProjectDetailResponse["comedyMontage"]>;

type ComedyJobView = {
  code?: string;
  version?: number;
  customerSummary?: string;
};

async function readComedyJob(projectId: string): Promise<ComedyJobView | null> {
  const res = await fetch(
    `/api/studio/orchestrator/generative-production?projectId=${encodeURIComponent(projectId)}`
  );
  if (!res.ok) return null;
  return (await res.json()) as ComedyJobView;
}

/**
 * Existing comedy timeline. Adjustments go through the same unpaid follow-up
 * as the chat. It does not generate new pictures, voices, or music.
 */
export function ComedyMontageEditor(props: {
  projectId: string;
  montage: Montage;
  playbackUrl: string | null;
  /** False when the player is showing an earlier export. */
  canAdjust?: boolean;
  selectedLabel?: string | null;
}) {
  const { montage } = props;
  const canAdjust = props.canAdjust !== false;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloads, setDownloads] = useState<{
    cheffComparison: boolean;
    rastaComparison: boolean;
    proof: boolean;
    pose: boolean;
  } | null>(null);
  const [dialoguePlayback, setDialoguePlayback] = useState(false);
  const [restoredPlate, setRestoredPlate] = useState(false);
  const [pronunciation, setPronunciation] = useState(false);
  const [proofMotion, setProofMotion] = useState(false);
  const [proofPlayback, setProofPlayback] = useState(false);

  useEffect(() => {
    let stop = false;
    void (async () => {
      const directed = await fetch(
        `/api/studio/orchestrator/generative-production?projectId=${encodeURIComponent(props.projectId)}&directed=status`
      );
      if (directed.ok) {
        const status = (await directed.json()) as {
          playbackReady?: boolean;
          restoredPlateReady?: boolean;
          pronunciationReady?: boolean;
          proofMotionReady?: boolean;
          proofPlaybackReady?: boolean;
        };
        if (!stop) {
          setDialoguePlayback(status.playbackReady === true);
          setRestoredPlate(status.restoredPlateReady === true);
          setPronunciation(status.pronunciationReady === true);
          setProofMotion(status.proofMotionReady === true);
          setProofPlayback(status.proofPlaybackReady === true);
        }
      }
      const res = await fetch(
        `/api/studio/comedy-performance-trial?projectId=${encodeURIComponent(props.projectId)}&asset=catalog`
      ).catch(() => null);
      if (!res?.ok || stop) return;
      const data = (await res.json()) as {
        cheffComparison?: boolean;
        rastaComparison?: boolean;
        proof?: boolean;
        pose?: boolean;
      };
      if (!stop) {
        setDownloads({
          cheffComparison: Boolean(data.cheffComparison),
          rastaComparison: Boolean(data.rastaComparison),
          proof: Boolean(data.proof),
          pose: Boolean(data.pose),
        });
      }
    })();
    return () => {
      stop = true;
    };
  }, [props.projectId]);

  const followJob = async (startedVersion: number) => {
    for (let attempt = 0; attempt < 90; attempt += 1) {
      const data = await readComedyJob(props.projectId).catch(() => null);
      if (!data) return;
      if (data.code === "MONTAGE_HELD") {
        setError(data.customerSummary ?? "De montage is mislukt. De vorige versie blijft staan.");
        setNote(null);
        return;
      }
      if (data.code === "EXPORT_READY" && (data.version ?? 0) > startedVersion) {
        setNote(data.customerSummary ?? `Nieuwe versie v${data.version}. Versie ${startedVersion} blijft beschikbaar.`);
        setError(null);
        return;
      }
      setNote("De montage loopt nog. Vernieuwen vindt dezelfde opdracht terug. De vorige versie blijft staan.");
      await new Promise((resolve) => setTimeout(resolve, 4000));
    }
    setNote("De montage loopt nog. Vernieuw de pagina: de worker gaat door en de vorige versie blijft staan.");
  };

  useEffect(() => {
    if (!canAdjust) return;
    let stop = false;
    void (async () => {
      const data = await readComedyJob(props.projectId).catch(() => null);
      if (!data || stop) return;
      if (data.code === "RUNNING") {
        setBusy(true);
        setError(null);
        await followJob(Math.max(0, (data.version ?? montage.version) - 0));
        if (!stop) setBusy(false);
      } else if (data.code === "MONTAGE_HELD") {
        setError(data.customerSummary ?? "De montage is mislukt. De vorige versie blijft staan.");
      }
    })();
    return () => {
      stop = true;
    };
    // The stored version is the baseline for this page load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAdjust, props.projectId]);

  const lengthenEndCard = async () => {
    if (!canAdjust || busy) return;
    const current = await readComedyJob(props.projectId).catch(() => null);
    if (current?.code === "RUNNING") {
      setBusy(true);
      setNote("De montage loopt nog. Vernieuwen vindt dezelfde opdracht terug. De vorige versie blijft staan.");
      await followJob(current.version ?? montage.version);
      setBusy(false);
      return;
    }
    const startedVersion = current?.version ?? montage.version;
    setBusy(true);
    setError(null);
    setNote("De montage loopt nog. De vorige versie blijft staan. De montage gebruikt de opgeslagen beelden.");
    try {
      const res = await fetch("/api/studio/orchestrator/generative-production", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "eindkaart langer", projectId: props.projectId }),
      });
      const data = (await res.json()) as ComedyJobView & { ok?: boolean };
      if (data.code === "MONTAGE_HELD" || (!res.ok && data.ok === false && data.code !== "RUNNING")) {
        setError(data.customerSummary ?? "De montage is mislukt. De vorige versie blijft staan.");
        setNote(null);
        return;
      }
      if (data.code === "EXPORT_READY" && (data.version ?? 0) > startedVersion) {
        setNote(data.customerSummary ?? `Nieuwe versie v${data.version}. Versie ${startedVersion} blijft beschikbaar.`);
        return;
      }
      await followJob(startedVersion);
    } catch {
      await followJob(startedVersion);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4" data-testid="comedy-montage-editor">
      <div>
        <h1 className="text-lg font-semibold text-zinc-900">
          {props.selectedLabel ?? `Montage v${montage.version}`}
        </h1>
        <p className="text-sm text-zinc-600">
          Productie {montage.productionHc} HC · beeldwerk {montage.stillHc} HC · totaal {montage.totalHc} HC
        </p>
      </div>
      {downloads && (downloads.cheffComparison || downloads.rastaComparison || downloads.proof || downloads.pose) ? (
        <div className="flex flex-wrap gap-2 text-sm">
          {downloads.cheffComparison ? (
            <a className="rounded-lg border border-zinc-300 px-3 py-2" href={`/api/studio/comedy-performance-trial?projectId=${encodeURIComponent(props.projectId)}&asset=compare&speaker=cheff&download=1`}>CHEFF v2 v3 v4</a>
          ) : null}
          {downloads.rastaComparison ? (
            <a className="rounded-lg border border-zinc-300 px-3 py-2" href={`/api/studio/comedy-performance-trial?projectId=${encodeURIComponent(props.projectId)}&asset=compare&speaker=rasta&download=1`}>Rasta v2 v3 v4</a>
          ) : null}
          {downloads.proof ? (
            <a className="rounded-lg border border-zinc-300 px-3 py-2" href={`/api/studio/comedy-performance-trial?projectId=${encodeURIComponent(props.projectId)}&asset=video&trialId=cheff-punchline-eleven_v3&download=1`}>Proefshot CHEFF</a>
          ) : null}
          {downloads.pose ? (
            <a className="rounded-lg border border-zinc-300 px-3 py-2" href={`/api/studio/comedy-performance-trial?projectId=${encodeURIComponent(props.projectId)}&asset=pose&download=1`}>CHEFF-startpose</a>
          ) : null}
        </div>
      ) : null}
      {restoredPlate ? (
        <div className="space-y-2">
          <p className="text-sm text-zinc-600">
            Vergelijking. Het herstelde beeld is geen nieuwe characterreferentie. CHEFFs pixelverschil van 0 is gemeten tegen het eerdere tuinbeeld, niet tegen zijn portret. Rasta’s shirt blijft kort en open, anders dan het portret.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <figure className="space-y-2">
              <img className="w-full rounded-xl bg-black" alt="Goedgekeurd portret van Rasta" src={`/api/studio/orchestrator/generative-production?projectId=${encodeURIComponent(props.projectId)}&directed=ref-rasta`} />
              <figcaption className="text-sm text-zinc-600">Rasta, goedgekeurd portret. Langere mouwen en een dichter shirt.</figcaption>
            </figure>
            <figure className="space-y-2">
              <img className="w-full rounded-xl bg-black" alt="Hersteld gezamenlijk bronbeeld" src={`/api/studio/orchestrator/generative-production?projectId=${encodeURIComponent(props.projectId)}&directed=restored-plate`} />
              <figcaption className="text-sm text-zinc-600">Hersteld tuinbeeld. Langere dreadlocks, korte mouwen en een open shirt. De koksmutsspeld zit op de borstzak.</figcaption>
            </figure>
            <figure className="space-y-2">
              <img className="w-full rounded-xl bg-black" alt="Goedgekeurd portret van CHEFF" src={`/api/studio/orchestrator/generative-production?projectId=${encodeURIComponent(props.projectId)}&directed=ref-cheff`} />
              <figcaption className="text-sm text-zinc-600">CHEFF, goedgekeurd portret. Muts, groen schort, groene das, handschoenen.</figcaption>
            </figure>
          </div>
          <p className="text-sm text-zinc-600">Proeframing vóór nieuwe aanvragen: beweging 80 HC, lipsync 100 HC per geslaagde stem. Bestaande stemmen en SFX worden hergebruikt.</p>
        </div>
      ) : null}
      {proofMotion ? (
        <div className="space-y-2">
          <video className="w-full max-w-sm rounded-xl bg-black" controls playsInline src={`/api/studio/orchestrator/generative-production?projectId=${encodeURIComponent(props.projectId)}&directed=proof-motion`} />
          <p className="text-sm text-zinc-600">Bewegingsbron van de dialoogproef, vóór lipsync.</p>
        </div>
      ) : null}
      {proofPlayback ? (
        <div className="space-y-2">
          <video className="w-full max-w-sm rounded-xl bg-black" controls playsInline src={`/api/studio/orchestrator/generative-production?projectId=${encodeURIComponent(props.projectId)}&directed=proof-play`} />
          <p className="text-sm text-zinc-600">Dialoogproef. Dit is een proef, geen vervanging van Montage v2.</p>
          <a className="inline-block rounded-lg border border-zinc-300 px-3 py-2 text-sm" href={`/api/studio/orchestrator/generative-production?projectId=${encodeURIComponent(props.projectId)}&directed=proof-play&download=1`}>Dialoogproef downloaden</a>
        </div>
      ) : null}
      {pronunciation ? (
        <div className="space-y-2">
          <audio
            className="w-full max-w-sm"
            controls
            src={`/api/studio/orchestrator/generative-production?projectId=${encodeURIComponent(props.projectId)}&directed=pronunciation`}
          />
          <p className="text-sm text-zinc-600">
            Nieuwe punchline-opname ter vergelijking. De ondertitel blijft “blowen”. De vorige opname blijft staan.
          </p>
        </div>
      ) : null}
      {dialoguePlayback ? (
        <div className="space-y-2">
          <video
            className="w-full max-w-sm rounded-xl bg-black"
            controls
            playsInline
            src={`/api/studio/orchestrator/generative-production?projectId=${encodeURIComponent(props.projectId)}&directed=play`}
          />
          <a
            className="inline-block rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            href={`/api/studio/orchestrator/generative-production?projectId=${encodeURIComponent(props.projectId)}&directed=play&download=1`}
          >
            Eerdere dialoogproef downloaden
          </a>
        </div>
      ) : null}
      {props.playbackUrl ?
        <video
          className="w-full max-w-sm rounded-xl bg-black"
          controls
          playsInline
          src={props.playbackUrl}
        />
      : null}
      <dl className="grid gap-2 text-sm text-zinc-800">
        <div>
          <dt className="text-zinc-500">Muziek</dt>
          <dd>volume {montage.musicVolume.toFixed(2)}</dd>
        </div>
        <div>
          <dt className="text-zinc-500">Eindkaart</dt>
          <dd>
            {montage.endCardText} · {montage.endCardSeconds}s
          </dd>
        </div>
      </dl>
      <ol className="space-y-2">
        {montage.segments.map((segment) => (
          <li key={`${segment.id}-${segment.startSeconds}`} className="rounded-lg border border-zinc-200 px-3 py-2 text-sm">
            <p className="font-medium text-zinc-900">
              {segment.role} · {segment.startSeconds.toFixed(1)}s · {segment.durationSeconds.toFixed(1)}s
            </p>
            {segment.text ? <p className="text-zinc-700">{segment.text}</p> : null}
          </li>
        ))}
      </ol>
      {canAdjust ?
        <button
          type="button"
          disabled={busy}
          onClick={() => void lengthenEndCard()}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {busy ? "Bezig…" : "Eindkaart 1 seconde langer"}
        </button>
      : <p className="text-sm text-zinc-700">Je bekijkt een eerdere versie. Aanpassen gebeurt vanuit de laatste montage.</p>}
      {note ? <p className="text-sm text-zinc-700">{note}</p> : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </section>
  );
}
