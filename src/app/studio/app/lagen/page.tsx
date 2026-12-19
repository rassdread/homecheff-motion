"use client";

import { useEffect, useState } from "react";
import { StudioPayConfirm } from "@/components/studio-2/studio-pay-confirm";
import { TERRACE_ACCEPT_LABEL } from "@/lib/studio-2-layer-quote";
import { OPENING_CLIP_LABEL, openingClipPreparation } from "@/lib/studio-2-opening-motion";
import { lampFinishPlan } from "@/lib/studio-2-lamp-motion-plan";

const clip = openingClipPreparation();
const plan = lampFinishPlan();

export default function LayerReviewPage() {
  const [busy, setBusy] = useState(false);
  const [clipBusy, setClipBusy] = useState(false);
  const [note, setNote] = useState("");
  const [clipNote, setClipNote] = useState("");
  const [terraceDone, setTerraceDone] = useState(false);
  const [clipDone, setClipDone] = useState(false);

  useEffect(() => {
    void fetch("/api/studio/approved-opening").then(async (response) => {
      const body = await response.json() as { terraceReady?: boolean };
      if (body.terraceReady === true) setTerraceDone(true);
    }).catch(() => undefined);
  }, []);

  async function confirmTerrace() {
    if (busy || terraceDone) return;
    setBusy(true);
    setNote("");
    const response = await fetch("/api/studio/approved-opening", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirmedLabel: TERRACE_ACCEPT_LABEL, projectId: "local-episode-onder-de-lampen" }),
    });
    const body = await response.json() as { duplicate?: boolean; protectedFile?: boolean };
    setBusy(false);
    if (body.duplicate === true) {
      setTerraceDone(true);
      setNote("Deze bestrating is al verstuurd. Er gaat geen tweede aanvraag uit.");
    } else if (body.protectedFile === true) {
      setTerraceDone(true);
      setNote("De bestrating is toegevoegd. Pixels buiten het masker zijn gelijk aan de goedgekeurde opening.");
    } else setNote("De aanvraag is niet als geslaagde correctie opgeslagen. Er is geen tweede poging gestart.");
  }

  async function confirmClip() {
    if (clipBusy || clipDone || !terraceDone) return;
    setClipBusy(true);
    setClipNote("");
    const response = await fetch("/api/studio/approved-opening", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirmedLabel: OPENING_CLIP_LABEL, projectId: "local-episode-onder-de-lampen" }),
    });
    const body = await response.json() as { duplicate?: boolean; ok?: boolean };
    setClipBusy(false);
    if (body.duplicate === true) {
      setClipDone(true);
      setClipNote("Deze animatie is al verstuurd. Er gaat geen tweede aanvraag uit.");
    } else if (body.ok === true) {
      setClipDone(true);
      setClipNote("De clip is ontvangen en gecontroleerd op formaat, duur en geluid.");
    } else setClipNote("De aanvraag is niet als geslaagde clip opgeslagen. Er is geen tweede poging gestart.");
  }

  return (
    <main style={{ padding: 24, maxWidth: 1100 }}>
      <h1>Opening</h1>
      <p>De potcorrectie is uitgevoerd en goedgekeurd. Dit beeld is de basis. De pot wordt niet opnieuw besteld.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 }}>
        <article>
          <a href="/api/studio/approved-opening?file=protected.png"><img src="/api/studio/approved-opening?file=protected.png" alt="Goedgekeurde opening zonder de extra pot" style={{ width: "100%" }} /></a>
          <strong>Goedgekeurde opening, 1530×2720</strong>
        </article>
        <article>
          <a href="/api/studio/approved-opening?file=terrace-full.png"><img src="/api/studio/approved-opening?file=terrace-full.png" alt="Voorgesteld bestratingsmasker rechtsonder" style={{ width: "100%" }} /></a>
          <strong>Voorgesteld masker, rechtsonder</strong>
          <p>Rood is het gras dat een terras mag worden. Tussen de voorste pot en het masker blijft een strook gras.</p>
        </article>
        <article>
          <a href="/api/studio/approved-opening?file=terrace-crop.png"><img src="/api/studio/approved-opening?file=terrace-crop.png" alt="Vergrote uitsnede van de bestratingselectie" style={{ width: "100%" }} /></a>
          <strong>Vergrote uitsnede</strong>
        </article>
      </div>
      <StudioPayConfirm
        title="A. Bestrating"
        estimate="Geschat beeld: $0,0336 bij 1K of $0,0504 bij 2K."
        variable="Twee invoerbeelden en thinking zijn niet vooraf bekend. Dit is geen harde factuurgrens. Eén aanvraag, geen herkansing."
        label={TERRACE_ACCEPT_LABEL}
        busy={busy}
        done={terraceDone}
        doneMessage="De bestrating is ontvangen en lokaal beschermd."
        onConfirm={() => void confirmTerrace()}
      />
      {note ? <p>{note}</p> : null}
      <h2>B. Eerste animatie, voorbereid</h2>
      <p>Zes seconden vanuit de opening met bestrating, daarna lokaal ingekort tot 5,60 seconden zodat de entree op de zin van DESIGNER begint. Rasta geeft water, de hakken naderen buiten beeld, hij stopt, de gieter gaat rechtop, beide kijken naar rechts. Geen mondbeweging, geen DESIGNER in beeld.</p>
      <p>Proefverzoek, niet verzonden: {clip.request.model}, {clip.request.resolution}, {clip.request.duration} seconden, audio {clip.request.audio ? "aan" : "uit"}, is_rec {clip.request.is_rec ? "aan" : "uit"}, off_peak {clip.request.off_peak ? "aan" : "uit"}. Startbeeld {clip.startPixels}, {clip.startAspect}. Vidu heeft geen apart aspectveld; de verhouding volgt het startbeeld. Verwacht eindformaat {clip.expectedOutput}. {clip.credits} credits, ${clip.usd.toFixed(2)}.</p>
      <StudioPayConfirm
        title="B. Eerste Vidu-clip"
        estimate={`Lijstprijs viduq3-turbo 1080p: ${clip.credits} credits, $${clip.usd.toFixed(2)}.`}
        variable="Provider-audio uit. De bestaande montage van 46,19 seconden blijft leidend. Deze zes seconden zitten al in de bewegingsraming."
        label={terraceDone ? OPENING_CLIP_LABEL : "Eerst de bestrating afronden"}
        busy={clipBusy}
        done={clipDone}
        doneMessage="De eerste clip is ontvangen."
        disabled={!terraceDone}
        onConfirm={() => void confirmClip()}
      />
      {clipNote ? <p>{clipNote}</p> : null}
      <h2>C. Entree van DESIGNER, voorbereid</h2>
      <p>Eén plaat waarin de camera verder naar rechts kijkt. Het terras loopt door, DESIGNER komt op haar goedgekeurde enkellaarsjes aan, Rasta en CHEFF kijken al. De gieterstand volgt het laatste bruikbare frame van de eerste animatie. Dat frame is er nog niet.</p>
      <StudioPayConfirm
        title="C. Entreeplaat"
        estimate="Geschat beeld bij 2K: $0,0504."
        variable="Thinking is onbekend. De plaat wacht op het laatste frame van de animatie."
        label="Nog niet te bestellen"
        busy={false}
        done={false}
        doneMessage=""
        disabled
        onConfirm={() => undefined}
      />
      <h2>Kosten</h2>
      <p>Betaald voor deze aflevering, vóór de pot: $0,94877. De potcorrectie is ontvangen en goedgekeurd. In het opgeslagen verslag staan geen tokenprijzen: berekend bedrag leeg, factuur leeg. Die kosten zijn daarom onbekend en worden niet opnieuw besteld.</p>
      <p>Nog niet besteld: bestrating $0,0336 of $0,0504 plus onbekende thinking, eerste clip ${clip.usd.toFixed(2)} binnen de bewegingsraming van ${plan.motionUsd.toFixed(2)}, lipsync ${plan.lipsyncUsd.toFixed(2)}, entreeplaat $0,0504 plus onbekende thinking. Er is geen HC gereserveerd.</p>
      <p><a href="/studio/app/kandidaat">Storyboard met geluid</a></p>
    </main>
  );
}
