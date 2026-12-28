"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";

type Shot = { id: string; plateUrl: string | null; endPlateUrl?: string | null; motionUrl?: string | null; speechUrl: string | null; speaker: string | null };
type Review = {
  live?: { status?: string; title?: string; savedForLater?: boolean; previewVersion?: number; durationSeconds?: number; error?: string; firstApproval?: { approvedAt?: string } | null };
  currentVersion?: number;
  staleLink?: boolean;
  plates?: Shot[];
  audioMasterUrl?: string | null;
  dialogueStemUrl?: string | null;
  commercialStemUrl?: string | null;
  sfxStemUrl?: string | null;
  musicUrl?: string | null;
  previewUrl?: string | null;
  subtitleUrl?: string | null;
  subtitledUrl?: string | null;
  endPoseUrl?: string | null;
  previousPreviewUrl?: string | null;
  previousVersion?: number | null;
  musicWarning?: { shorter?: boolean; messageNl?: string | null; messageEn?: string | null };
  shortCut?: { plannedSeconds?: number; targetSeconds?: number; fullEpisodeKept?: boolean };
  costConfirmationRequired?: boolean;
  clothingChoices?: Array<{ characterName: string; garments: string; branded: boolean; reason: string }>;
  clothingRepair?: { paidRequired?: string[]; estimatedUsdMin?: number; estimatedUsdMax?: number; started?: boolean };
  qcBlocked?: boolean;
  qcSummary?: string | null;
  qcRecords?: Array<{ sceneId: string; result: string; reason: string; method: string }>;
  v9Concept?: {
    version?: number;
    rendered?: boolean;
    shots?: Array<{ id: string; status: string; note: string; renderedInV9?: boolean }>;
    plateAudit?: Array<{ shotId: string; currentOutfit: string; desiredOutfit: string; reuse: string; correction: string }>;
    references?: {
      missing?: string[];
      missingRequired?: string[];
      available?: Array<{ id: string; role: string; note: string; previewPath?: string; localOnly?: boolean }>;
      shotBindings?: Array<{ shotId: string; referenceIds: string[]; ready?: boolean }>;
      layout?: { left?: string; center?: string; rightBackground?: string };
      streetViewInVideo?: boolean;
      customerCopied?: boolean;
    };
    cost?: { estimatedPlateUsdMin?: number; estimatedPlateUsdMax?: number };
  };
};

export default function ReviewPage() {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const projectId = params.id;
  const token = search.get("token") ?? "";
  const [locale] = useLocale();
  const en = locale === "en";
  const say = (nl: string, english: string) => (en ? english : nl);
  const [review, setReview] = useState<Review | null>(null);
  const [enlarged, setEnlarged] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [change, setChange] = useState("");
  const [costConfirmed, setCostConfirmed] = useState(false);

  useEffect(() => {
    const query = new URLSearchParams({ projectId });
    if (token) query.set("token", token);
    void fetch(`/api/studio/customer-approval?${query.toString()}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          setNote(en ? "This review is not available." : "Deze beoordeling is niet beschikbaar.");
          return;
        }
        setReview(await response.json() as Review);
      })
      .catch(() => setNote(en ? "This review could not be loaded." : "Deze beoordeling kon niet worden geladen."));
  }, [projectId, token, en]);

  async function act(stage: "first" | "final" | "save" | "change") {
    const response = await fetch("/api/studio/customer-approval", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        projectId,
        stage,
        instruction: change,
        token,
        costConfirmed,
        version: review?.currentVersion ?? review?.live?.previewVersion,
      }),
    });
    const body = await response.json() as { ok?: boolean; code?: string; motionStarted?: boolean };
    setNote(body.ok
      ? (stage === "save"
        ? say("Opgeslagen. Je kunt later verdergaan.", "Saved. You can continue later.")
        : stage === "first" && body.motionStarted === false
          ? say("Versie goedgekeurd. Animatie start pas na de vereiste productiegoedkeuring.", "Version approved. Animation starts only after the required production approval.")
          : stage === "first"
            ? say("Animatie is gestart. Dit kan enkele minuten duren.", "Animation has started. This can take a few minutes.")
            : say("Je keuze is bewaard.", "Your choice is saved."))
      : (body.code || say("De keuze is niet bewaard.", "The choice was not saved.")));
    if (body.ok && stage === "first" && body.motionStarted !== false) {
      const started = Date.now();
      while (Date.now() - started < 12 * 60 * 1000) {
        await new Promise((resolve) => setTimeout(resolve, 4000));
        const poll = await fetch(`/api/studio/customer-production?projectId=${encodeURIComponent(projectId)}`, { cache: "no-store" });
        const liveBody = await poll.json() as { status?: string; live?: { status?: string; error?: string } };
        const status = liveBody.live?.status ?? liveBody.status;
        if (status === "awaiting_final_approval" || status === "completed" || status === "needs_review" || status === "failed") {
          window.location.reload();
          return;
        }
      }
    }
  }

  if (!review) {
    return <main className="s2-review" style={{ paddingLeft: 16, paddingRight: 16, paddingTop: 16 }}><h1>{say("Beoordeling", "Review")}</h1><p>{note || say("Laden…", "Loading…")}</p></main>;
  }

  const resumeLookCheck = review.live?.status === "needs_review" && review.live?.error === "PLATE_QC_NEEDS_REVIEW" && Boolean(review.live?.firstApproval?.approvedAt);
  const first = review.live?.status === "awaiting_first_approval" || resumeLookCheck;
  const final = review.live?.status === "awaiting_final_approval";
  const version = review.currentVersion ?? review.live?.previewVersion;

  return (
    <main className="s2-review" style={{ maxWidth: 720, width: "100%", margin: "0 auto", paddingLeft: 16, paddingRight: 16, paddingTop: 16, overflowWrap: "anywhere" }}>
      <h1>{review.live?.title || say("Beoordeling", "Review")}</h1>
      <p>{say("Actuele versie", "Current version")}: {version ?? "—"}</p>
      {review.staleLink ? <p>{say("Deze link hoorde bij een oudere versie. Je ziet nu de laatste actuele versie.", "This link belonged to an older version. You now see the latest current version.")}</p> : null}
      <p className="s2-muted">{resumeLookCheck ? say("Je goedkeuring is bewaard. Animatie kan starten na de kijkcontrole.", "Your approval is saved. Animation can start after the look check.") : review.live?.status === "needs_review" ? say("De automatische controle heeft deze productie stilgezet. Bekijk de beelden voordat er iets nieuws wordt besteld.", "Automatic control stopped this production. Review the pictures before anything new is ordered.") : first ? say("Keur eerst de beelden en het geluid goed. Animatie start daarna.", "Approve the pictures and sound first. Animation starts after that.") : say("Beoordeel de definitieve video.", "Review the final video.")}</p>
      {review.live?.error ? <p className="s2-note">{review.live.error}</p> : null}
      {review.qcSummary ? <p className="s2-note">{review.qcSummary}</p> : null}
      {(review.qcRecords ?? []).length ? (
        <ul className="s2-qc-list">
          {(review.qcRecords ?? []).map((record, index) => (
            <li key={`${record.sceneId}-${index}`}>{`${record.sceneId}: ${record.result}. ${record.reason}`}</li>
          ))}
        </ul>
      ) : null}
      {review.qcBlocked ? <p className="s2-note">{say("Interne kwaliteitscontrole is nog niet afgerond. Goedkeuren blijft geblokkeerd tot de verplichte controles klaar zijn.", "Internal quality control is not finished. Approval stays blocked until the mandatory checks are done.")}</p> : null}
      {first && review.qcBlocked !== true ? <p className="s2-note">{say("Automatische controle heeft geen harde fout gevonden. Identiteit, beweging en uitspraak blijven een kijk- en luistercontrole.", "Automatic control found no hard failure. Identity, motion and pronunciation still need a look and listen check.")}</p> : null}
      {review.musicWarning?.shorter ? <p>{en ? review.musicWarning.messageEn : review.musicWarning.messageNl}</p> : null}
      {review.previewUrl ? (
        <section>
          <h2>{first ? say("Volledige storyboardvideo", "Full storyboard video") : say("Definitieve video", "Final video")}</h2>
          <video controls src={review.previewUrl} style={{ width: "100%", maxWidth: 360 }} />
          {review.previewUrl ? <p><a href={`${review.previewUrl}${review.previewUrl.includes("?") ? "&" : "?"}download=1`}>{say("Download deze versie", "Download this version")}</a></p> : null}
        </section>
      ) : null}
      <section>
        <h2>{say("Alle scènebeelden", "All scene pictures")}</h2>
        <div className="s2-actions" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {(review.plates ?? []).map((shot) => shot.plateUrl ? (
            <button key={shot.id} type="button" className="s2-quiet" onClick={() => setEnlarged(shot.plateUrl)}>
              <img src={shot.plateUrl} alt={shot.id} width={96} height={170} />
            </button>
          ) : null)}
        </div>
        {enlarged ? <img src={enlarged} alt="" style={{ width: "100%", maxWidth: 360 }} /> : null}
      </section>
      {(review.plates ?? []).some((shot) => shot.motionUrl) ? (
        <section>
          <h2>{say("Afzonderlijke fragmenten", "Separate fragments")}</h2>
          {(review.plates ?? []).filter((shot) => shot.motionUrl).map((shot) => (
            <figure key={`${shot.id}-motion`}>
              <figcaption>{shot.id}</figcaption>
              <video controls src={shot.motionUrl ?? undefined} style={{ width: "100%", maxWidth: 360 }} />
              {shot.motionUrl ? <p><a href={`${shot.motionUrl}${shot.motionUrl.includes("?") ? "&" : "?"}download=1`}>{say("Download dit fragment", "Download this fragment")}</a></p> : null}
            </figure>
          ))}
        </section>
      ) : null}
      <section>
        <h2>{say("Geluid", "Sound")}</h2>
        {review.audioMasterUrl ? <p>{say("Volledige audiomix", "Full audio mix")}<audio controls src={review.audioMasterUrl} /></p> : null}
        {review.dialogueStemUrl ? <p>{say("Dialoog afzonderlijk", "Dialogue separately")}<audio controls src={review.dialogueStemUrl} /></p> : null}
        {review.commercialStemUrl ? <p>{say("Reclame apart", "Commercial separately")}<audio controls src={review.commercialStemUrl} /></p> : null}
        {review.musicUrl ? <p>{say("Muziek afzonderlijk", "Music separately")}<audio controls src={review.musicUrl} /></p> : null}
        {review.sfxStemUrl ? <p>{say("Geluidseffecten afzonderlijk", "Sound effects separately")}<audio controls src={review.sfxStemUrl} /></p> : null}
      </section>
      <section>
        <h2>{say("Ondertiteling", "Subtitles")}</h2>
        {review.subtitledUrl ? <video controls src={review.subtitledUrl} style={{ width: "100%", maxWidth: 360 }} /> : null}
        {review.subtitleUrl ? <p><a href={review.subtitleUrl}>{say("Ondertitelbestand openen", "Open subtitle file")}</a></p> : null}
      </section>
      {review.endPoseUrl ? (
        <section>
          <h2>{say("Eindpose", "End pose")}</h2>
          <button type="button" className="s2-quiet" onClick={() => setEnlarged(review.endPoseUrl ?? null)}>
            <img src={review.endPoseUrl} alt={say("Eindpose", "End pose")} width={180} height={320} />
          </button>
        </section>
      ) : null}
      {review.previousPreviewUrl ? (
        <section>
          <h2>{say("Vergelijking met vorige versie", "Comparison with previous version")}</h2>
          <p>{say("Vorige versie", "Previous version")}: {review.previousVersion}</p>
          <video controls src={review.previousPreviewUrl} style={{ width: "100%", maxWidth: 360 }} />
        </section>
      ) : null}
      {review.shortCut ? <p>{say("Korte socialmediaversie blijft een voorstel. De volledige aflevering blijft behouden.", "The short social cut stays a proposal. The full episode stays available.")} {review.shortCut.plannedSeconds}s / {review.shortCut.targetSeconds}s</p> : null}
      {review.clothingChoices?.length ? (
        <section>
          <h2>{say("Kledingkeuze", "Clothing choice")}</h2>
          <p>{say("Een beroep betekent niet automatisch werkkleding. Je kunt dit via de chat aanpassen.", "A profession does not automatically mean workwear. You can change this in chat.")}</p>
          <ul>
            {review.clothingChoices.map((choice) => (
              <li key={choice.characterName}>{choice.characterName}: {choice.garments} ({choice.branded ? say("met goedgekeurde branding", "with approved branding") : say("zonder kledinglogo", "without clothing logo")})</li>
            ))}
          </ul>
          {review.clothingRepair?.paidRequired?.length ? <p>{say("Huidige platen vragen nog kledingherstel. Betaald herstel is niet gestart.", "Current plates still need clothing repair. Paid repair has not started.")} {review.clothingRepair.estimatedUsdMin}–{review.clothingRepair.estimatedUsdMax} USD</p> : null}
        </section>
      ) : null}
      {review.v9Concept ? (
        <section>
          <h2>{say("Conceptversie 9", "Concept version 9")}</h2>
          <p>{review.v9Concept.rendered ? say("Versie 9 is gerenderd voor eigenaarsbeoordeling. Versie 8 blijft beschikbaar als vergelijking.", "Version 9 is rendered for owner review. Version 8 remains available for comparison.") : say("Versie 8 blijft de laatst gerenderde montage. Gewenste kleding is nog niet gerenderd.", "Version 8 remains the last rendered cut. Desired clothing has not been rendered.")}</p>
          <ul>
            {(review.v9Concept.shots ?? []).map((shot) => (
              <li key={shot.id}>{shot.id}: {shot.status}. {shot.note}</li>
            ))}
          </ul>
          {review.v9Concept.plateAudit?.length ? (
            <table>
              <thead>
                <tr>
                  <th>{say("Plaat", "Plate")}</th>
                  <th>{say("Huidig", "Current")}</th>
                  <th>{say("Gewenst", "Desired")}</th>
                  <th>{say("Hergebruik", "Reuse")}</th>
                </tr>
              </thead>
              <tbody>
                {review.v9Concept.plateAudit.map((row) => (
                  <tr key={row.shotId}>
                    <td>{row.shotId}</td>
                    <td>{row.currentOutfit}</td>
                    <td>{row.desiredOutfit}</td>
                    <td>{row.reuse}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          {review.v9Concept.references?.available?.length ? (
            <>
              <h3>{say("Beschikbare referenties", "Available references")}</h3>
              <p>{say("Street View blijft een lokale indelingsreferentie en komt niet in de video. De bestaande klant op de kraamfoto's wordt niet overgenomen.", "Street View stays a local layout reference and does not enter the video. The existing customer on the stall photos is not reused.")}</p>
              {review.v9Concept.references.layout ? <p>{say("Links Sweet & Salt, in het midden de huidige oliebollenkraam, rechtsachter de Praxis-gevel als lokaal herkenningspunt.", "Left Sweet & Salt, center the current oliebol stall, right background the Praxis facade as a local landmark only.")}</p> : null}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                {review.v9Concept.references.available.map((reference) => (
                  <figure key={reference.id} style={{ width: 160, margin: 0 }}>
                    <img
                      src={`${reference.previewPath ?? ""}?projectId=${encodeURIComponent(projectId)}${token ? `&token=${encodeURIComponent(token)}` : ""}`}
                      alt={reference.id}
                      width={160}
                      height={110}
                      style={{ width: "100%", height: "auto", objectFit: "cover" }}
                    />
                    <figcaption>{reference.id}: {reference.note}</figcaption>
                  </figure>
                ))}
              </div>
              <ul>
                {(review.v9Concept.references.shotBindings ?? []).map((binding) => (
                  <li key={binding.shotId}>{binding.shotId}: {binding.referenceIds.length ? binding.referenceIds.join(", ") : say("geen fotoreferentie", "no photo reference")}</li>
                ))}
              </ul>
            </>
          ) : null}
          {(review.v9Concept.references?.missingRequired ?? review.v9Concept.references?.missing)?.length ? <p>{say("Ontbrekende Demy-referenties", "Missing Demy references")}: {(review.v9Concept.references?.missingRequired ?? review.v9Concept.references?.missing ?? []).join(", ")}</p> : <p>{review.v9Concept.rendered ? say("Alle vereiste Demy-referenties zijn lokaal aanwezig. Versie 9 wacht op eigenaarsbeoordeling.", "All required Demy references are present locally. Version 9 is waiting for owner review.") : say("Alle vereiste Demy-referenties zijn lokaal aanwezig. Conceptversie 9 is nog niet gerenderd.", "All required Demy references are present locally. Concept version 9 has not been rendered.")}</p>}
        </section>
      ) : null}
      <section>
        <h2>{say("Aanpassing aanvragen", "Request a change")}</h2>
        <textarea value={change} onChange={(event) => setChange(event.target.value)} rows={3} style={{ width: "100%" }} />
        <div className="s2-actions">
          <button type="button" className="s2-quiet" onClick={() => void act("change")}>{say("Aanpassing aanvragen", "Request a change")}</button>
          <Link className="s2-quiet" href={`/studio/app/proposal?projectId=${encodeURIComponent(projectId)}`}>{say("Open Studio-chat", "Open Studio chat")}</Link>
        </div>
      </section>
      {first ? (
        <label style={{ display: "block", margin: "12px 0" }}>
          <input type="checkbox" checked={costConfirmed} onChange={(event) => setCostConfirmed(event.target.checked)} />
          {" "}
          {say("Ik bevestig de vereiste kosten voordat animatie mag starten.", "I confirm the required costs before animation may start.")}
        </label>
      ) : null}
      <div className="s2-actions">
        {first ? <button type="button" className="s2-primary" disabled={!costConfirmed || review.qcBlocked} onClick={() => void act("first")}>{say("Goedkeuren en animeren", "Approve and animate")}</button> : null}
        {final ? <button type="button" className="s2-primary" disabled={review.qcBlocked} onClick={() => void act("final")}>{say("Video goedkeuren", "Approve video")}</button> : null}
        <button type="button" className="s2-quiet" onClick={() => void act("save")}>{say("Opslaan en later verdergaan", "Save and continue later")}</button>
      </div>
      {note ? <p>{note}</p> : null}
    </main>
  );
}
