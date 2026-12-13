"use client";

import { useState } from "react";
import type { AnimationProjectDetailResponse } from "@/types/animation-api";

type Montage = NonNullable<AnimationProjectDetailResponse["comedyMontage"]>;

/**
 * Existing comedy timeline. Adjustments go through the same unpaid follow-up
 * as the chat. It does not generate new pictures, voices, or music.
 */
export function ComedyMontageEditor(props: {
  projectId: string;
  montage: Montage;
  playbackUrl: string | null;
}) {
  const { montage } = props;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const lengthenEndCard = async () => {
    setBusy(true);
    setError(null);
    setNote("De vorige versie blijft staan. De montage gebruikt de opgeslagen beelden.");
    try {
      const res = await fetch("/api/studio/orchestrator/generative-production", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "eindkaart langer", projectId: props.projectId }),
      });
      const data = (await res.json()) as { customerSummary?: string; version?: number; ok?: boolean };
      if (!res.ok || data.ok === false) {
        setError(data.customerSummary ?? "De montage is niet gestart.");
        return;
      }
      setNote(data.customerSummary ?? `Nieuwe versie v${data.version ?? montage.version + 1}. Versie ${montage.version} blijft beschikbaar.`);
    } catch {
      setNote("Het verzoek duurde lang. Vernieuw de pagina: de worker gaat door en de vorige versie blijft staan.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4" data-testid="comedy-montage-editor">
      <div>
        <h1 className="text-lg font-semibold text-zinc-900">Montage v{montage.version}</h1>
        <p className="text-sm text-zinc-600">
          Productie {montage.productionHc} HC · beeldwerk {montage.stillHc} HC · totaal {montage.totalHc} HC
        </p>
      </div>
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
      <button
        type="button"
        disabled={busy}
        onClick={() => void lengthenEndCard()}
        className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
      >
        {busy ? "Bezig…" : "Eindkaart 1 seconde langer"}
      </button>
      {note ? <p className="text-sm text-zinc-700">{note}</p> : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </section>
  );
}
