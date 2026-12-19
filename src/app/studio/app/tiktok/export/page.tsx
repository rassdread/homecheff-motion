"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";
import { commercialKind, commercialPrompt, declarationText, defaultDirectPostDraft, type CreatorInfoView, type DirectPostDraft, type PrivacyLevel } from "@/lib/tiktok/publish-rules";
import { TikTokInternalGate } from "@/components/studio-2/tiktok-internal-gate";

function TikTokExportInner() {
  const [locale] = useLocale();
  const en = locale === "en";
  const [creator, setCreator] = useState<CreatorInfoView | null>(null);
  const [draft, setDraft] = useState<DirectPostDraft>(defaultDirectPostDraft());
  const [choice, setChoice] = useState<{ title: string; artist: string; songClipId: string } | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    void fetch("/api/studio/tiktok/choice?projectId=default", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as { choice?: { title: string; artist: string; songClipId: string } | null };
        setChoice(body.choice ?? null);
      })
      .catch(() => undefined);
    void fetch("/api/studio/tiktok/creator-info", { method: "POST" })
      .then(async (response) => {
        const body = (await response.json()) as { creator?: CreatorInfoView | null; errorCode?: string };
        if (body.creator) setCreator(body.creator);
        else setNotice(en ? "Connect TikTok to load creator info." : "Koppel TikTok om creator info te laden.");
      })
      .catch(() => setNotice(en ? "Connect TikTok to load creator info." : "Koppel TikTok om creator info te laden."));
  }, [en]);

  const kind = commercialKind(draft);
  const publishDisabled = busy || !draft.privacyLevel || (draft.commercialToggle && !draft.ownBrand && !draft.brandedContent) || ((kind === "branded_content" || kind === "both") && draft.privacyLevel === "SELF_ONLY");

  async function prepare(mode: "draft" | "direct", confirmSend: boolean) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    const response = await fetch("/api/studio/tiktok/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode,
        projectId: "default",
        confirmSend,
        idempotencyKey: `${mode}-default`,
        draft: { ...draft, confirmed: confirmSend, musicSoundId: choice?.songClipId ?? null },
      }),
    });
    const body = (await response.json()) as { ok?: boolean; prepared?: boolean; sent?: boolean; errorCode?: string; job?: { status?: string; publishId?: string | null }; draftMusicNote?: string | null };
    setBusy(false);
    if (!response.ok || body.ok === false) {
      setNotice(body.errorCode || (en ? "The TikTok action could not be completed." : "De TikTok-actie kon niet worden uitgevoerd."));
      return;
    }
    if (!confirmSend) {
      setNotice(mode === "draft"
        ? (en ? "Draft upload is prepared. Music selection via Direct Post is not available on this route. Nothing was sent." : "Conceptupload is voorbereid. Muziekkeuze via Direct Post is op deze route niet beschikbaar. Er is niets verzonden.")
        : (en ? "Direct Post is prepared. Nothing was sent until you confirm." : "Direct Post is voorbereid. Er is niets verzonden tot je bevestigt."));
      return;
    }
    setStatus(body.job?.status || "");
    setNotice(en ? "TikTok received the request. Processing can take a few minutes." : "TikTok heeft het verzoek ontvangen. Verwerking kan enkele minuten duren.");
  }

  return (
    <main>
      <p><Link href="/studio/app">{en ? "Back to Studio" : "Terug naar Studio"}</Link></p>
      <h1>{en ? "Publish to TikTok" : "Publiceren op TikTok"}</h1>
      <p className="s2-muted">{en ? "Studio does not add its promotional credit to a TikTok API export. The original project files stay unchanged." : "Studio voegt geen eigen promotionele vermelding toe aan een TikTok-API-export. De originele projectbestanden blijven ongewijzigd."}</p>
      <video src="/api/studio/tiktok/export-preview" controls style={{ width: "100%", maxWidth: 360, background: "#111" }} />
      <p className="s2-muted">{en ? "This TikTok export can be previewed here. A clean master download is not available on this route." : "Deze TikTok-export kun je hier bekijken. Een schone master downloaden is via deze route niet beschikbaar."}</p>
      {notice ? <p>{notice}</p> : null}
      {status ? <p>{en ? "Status" : "Status"}: {status}</p> : null}

      <section className="s2-stack">
        <h2>{en ? "Upload as draft" : "Naar TikTok als concept"}</h2>
        <p>{en ? "The video goes to the TikTok inbox. You finish and post it in TikTok. Music selection via Direct Post is not available on this route." : "De video gaat naar de TikTok-inbox. Je bewerkt en publiceert daarna in TikTok. Muziekkeuze via Direct Post is op deze route niet beschikbaar."}</p>
        <button type="button" className="s2-quiet" disabled={busy} onClick={() => void prepare("draft", false)}>{en ? "Prepare draft upload" : "Conceptupload voorbereiden"}</button>
        <button type="button" className="s2-primary" disabled={busy} onClick={() => { if (window.confirm(en ? "Send this video to TikTok as a draft?" : "Deze video als concept naar TikTok sturen?")) void prepare("draft", true); }}>{en ? "Send draft after confirmation" : "Concept versturen na bevestiging"}</button>
      </section>

      <section className="s2-stack">
        <h2>{en ? "Direct Post" : "Rechtstreeks publiceren"}</h2>
        {creator ? (
          <div className="s2-who">
            <div className="s2-avatar">{creator.avatarUrl ? <img src={creator.avatarUrl} alt="" /> : creator.nickname.slice(0, 1)}</div>
            <div>
              <strong>{creator.nickname}</strong>
              <div className="s2-muted">{creator.username ? `@${creator.username}` : ""}</div>
            </div>
          </div>
        ) : <p>{en ? "Creator info is loaded from TikTok before every Direct Post." : "Creator info wordt vóór iedere Direct Post bij TikTok opgehaald."}</p>}
        <label>{en ? "Caption" : "Beschrijving"}<textarea value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
        <label>{en ? "Hashtags" : "Hashtags"}<input value={draft.hashtags} onChange={(event) => setDraft({ ...draft, hashtags: event.target.value })} placeholder="#homecheff #lokaal" /></label>
        <label>{en ? "Privacy" : "Privacy"}
          <select value={draft.privacyLevel} onChange={(event) => setDraft({ ...draft, privacyLevel: event.target.value as PrivacyLevel | "" })}>
            <option value="">{en ? "Choose privacy" : "Kies privacy"}</option>
            {(creator?.privacyLevelOptions ?? []).map((option) => (
              <option key={option} value={option} disabled={(kind === "branded_content" || kind === "both") && option === "SELF_ONLY"}>{option}</option>
            ))}
          </select>
        </label>
        {(kind === "branded_content" || kind === "both") ? <p className="s2-muted">Branded content visibility cannot be set to private.</p> : null}
        <label><input type="checkbox" checked={draft.allowComment} disabled={creator?.commentDisabled} onChange={(event) => setDraft({ ...draft, allowComment: event.target.checked })} /> {en ? "Allow comments" : "Reacties toestaan"}</label>
        <label><input type="checkbox" checked={draft.allowDuet} disabled={creator?.duetDisabled} onChange={(event) => setDraft({ ...draft, allowDuet: event.target.checked })} /> {en ? "Allow Duet" : "Duet toestaan"}</label>
        <label><input type="checkbox" checked={draft.allowStitch} disabled={creator?.stitchDisabled} onChange={(event) => setDraft({ ...draft, allowStitch: event.target.checked })} /> {en ? "Allow Stitch" : "Stitch toestaan"}</label>
        <p>{en ? "Selected commercial music" : "Geselecteerde commerciële muziek"}: {choice ? `${choice.title} — ${choice.artist}` : (en ? "None" : "Geen")}</p>
        <label><input type="checkbox" checked={draft.commercialToggle} onChange={(event) => setDraft({ ...draft, commercialToggle: event.target.checked, ownBrand: false, brandedContent: false })} /> {en ? "This content promotes yourself, a brand, product or service" : "Deze content promoot jezelf, een merk, product of dienst"}</label>
        {draft.commercialToggle ? (
          <>
            <label><input type="checkbox" checked={draft.ownBrand} onChange={(event) => setDraft({ ...draft, ownBrand: event.target.checked })} /> {en ? "Your brand" : "Eigen merk"}</label>
            <label><input type="checkbox" checked={draft.brandedContent} onChange={(event) => setDraft({ ...draft, brandedContent: event.target.checked })} /> {en ? "Branded content" : "Betaalde samenwerking"}</label>
            {commercialPrompt(kind) ? <p>{commercialPrompt(kind)}</p> : <p>{en ? "You need to indicate if your content promotes yourself, a third party, or both." : "Geef aan of de content jezelf, een derde partij of beide promoot."}</p>}
          </>
        ) : null}
        <label><input type="checkbox" checked={draft.isAigc} onChange={(event) => setDraft({ ...draft, isAigc: event.target.checked })} /> {en ? "Label as AI-generated" : "Labelen als AI-gegenereerd"}</label>
        <p>{declarationText(kind)}</p>
        <button type="button" className="s2-quiet" disabled={busy} onClick={() => void prepare("direct", false)}>{en ? "Prepare Direct Post" : "Direct Post voorbereiden"}</button>
        <button type="button" className="s2-primary" disabled={publishDisabled} onClick={() => { if (window.confirm(declarationText(kind))) void prepare("direct", true); }}>{en ? "Post after confirmation" : "Publiceren na bevestiging"}</button>
      </section>
    </main>
  );
}

export default function TikTokExportPage() {
  const [locale] = useLocale();
  return (
    <TikTokInternalGate en={locale === "en"}>
      <TikTokExportInner />
    </TikTokInternalGate>
  );
}
