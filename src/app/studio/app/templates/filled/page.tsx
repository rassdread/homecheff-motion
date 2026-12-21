"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { bindStudioOwnerId, chatDraftStorageKey, currentChatDraftScope, estimateChatDraftCost, type ChatProductionDraft, type ChatScene } from "@/lib/studio-chat-production-draft";
import { studioPresetCards } from "@/lib/studio-preset-catalog";

export default function FilledTemplatePage() {
  const search = useSearchParams();
  const templateId = search.get("template") ?? "business-location";
  const projectId = search.get("projectId") ?? "";
  const preset = studioPresetCards().find((item) => item.id === templateId) ?? studioPresetCards().find((item) => item.id === "business-location");
  const [draft, setDraft] = useState<ChatProductionDraft | null>(null);
  const [costConfirmed, setCostConfirmed] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    const readLocal = () => {
      try {
        const scope = currentChatDraftScope(projectId || null);
        const unsigned = scope.ownerId === "local" || scope.ownerId === "anon";
        const keys = unsigned
          ? [chatDraftStorageKey(scope), chatDraftStorageKey({ ...scope, ownerId: "local" }), chatDraftStorageKey({ ...scope, ownerId: "anon" })]
          : [chatDraftStorageKey(scope)];
        for (const key of keys) {
          const raw = window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key);
          if (!raw) continue;
          return JSON.parse(raw) as ChatProductionDraft;
        }
        return null;
      } catch {
        return null;
      }
    };
    const local = readLocal();
    if (local) queueMicrotask(() => setDraft(local));
    void fetch("/api/me/account", { cache: "no-store" })
      .then((response) => response.json())
      .then((body: { id?: string; user?: { id?: string } }) => {
        bindStudioOwnerId(body.id ?? body.user?.id ?? null);
        const rebound = readLocal();
        if (rebound) setDraft(rebound);
      })
      .catch(() => undefined);
    if (!projectId) return;
    void fetch(`/api/studio/customer-chat-draft?projectId=${encodeURIComponent(projectId)}`)
      .then((response) => response.json())
      .then((body: { draft?: ChatProductionDraft }) => {
        if (body.draft) setDraft(body.draft);
      })
      .catch(() => undefined);
  }, [projectId]);

  const cost = useMemo(() => (draft ? estimateChatDraftCost(draft) : { usd: 0, hc: 0 }), [draft]);

  function persist(next: ChatProductionDraft) {
    const priced = { ...next, estimatedUsd: estimateChatDraftCost(next).usd, estimatedHc: estimateChatDraftCost(next).hc, paidStarted: false as const };
    setDraft(priced);
    window.localStorage.setItem(chatDraftStorageKey(currentChatDraftScope(priced.projectId)), JSON.stringify(priced));
    if (projectId) {
      void fetch("/api/studio/customer-chat-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, draft: priced }),
      }).catch(() => undefined);
    }
  }

  async function upload(field: string, file: File | undefined) {
    if (!file || !draft) return;
    const form = new FormData();
    form.set("file", file);
    const response = await fetch("/api/studio/library/media", { method: "POST", body: form });
    const body = await response.json().catch(() => null) as { asset?: { id?: string; fileName?: string } } | null;
    if (!response.ok || !body?.asset?.id) {
      setNote("Upload is niet opgeslagen. Log in om bestanden te bewaren.");
      return;
    }
    persist({
      ...draft,
      uploads: [...draft.uploads.filter((item) => item.field !== field), { field, assetId: body.asset.id, fileName: body.asset.fileName ?? file.name }],
      missing: draft.missing.filter((item) => item !== field),
    });
    setNote(`${field} is opgeslagen.`);
  }

  async function startProduction() {
    if (!draft || !costConfirmed) return;
    const response = await fetch("/api/studio/customer-production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        live: true,
        confirmed: true,
        projectId: draft.projectId,
        title: draft.business || draft.summary,
        messages: draft.conversation.length ? draft.conversation : [draft.idea],
      }),
    });
    const body = await response.json().catch(() => null) as { ok?: boolean; code?: string } | null;
    setNote(body?.ok ? "De gecontroleerde productieroute is aangeroepen. Beweging blijft uit tot een latere goedkeuring." : `Productie start niet: ${body?.code ?? response.status}.`);
  }

  if (!preset) {
    return <main><h1>Deze template is niet beschikbaar</h1></main>;
  }

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: 16 }}>
      <h1>{preset.title}</h1>
      <p>Het goedgekeurde gesprek staat in deze template. Er start geen betaalde productie zonder aparte kostenbevestiging.</p>
      {draft ? (
        <>
          <label className="s2-field">Bedrijfsnaam<input value={draft.business ?? ""} onChange={(event) => persist({ ...draft, business: event.target.value })} /></label>
          <label className="s2-field">Locatie<input value={draft.location ?? ""} onChange={(event) => persist({ ...draft, location: event.target.value })} /></label>
          <label className="s2-field">Muziek
            <select value={draft.music ?? ""} onChange={(event) => persist({ ...draft, music: event.target.value })}>
              <option value="">Kies muziek</option>
              {draft.music && !["luchtige comedy", "licht en warm", "eigen muziek"].includes(draft.music) ? (
                <option value={draft.music}>{draft.music}</option>
              ) : null}
              <option value="luchtige comedy">Luchtige comedy</option>
              <option value="licht en warm">Licht en warm</option>
              <option value="eigen muziek">Eigen muziek</option>
              <option value="Rustige kerstreggae">Rustige kerstreggae</option>
              <option value="Tropische Caribbean Christmas">Tropische Caribbean Christmas</option>
              <option value="Grappige kerstreggae">Grappige kerstreggae</option>
              <option value="Zonder muziek">Zonder muziek</option>
            </select>
          </label>
          <label className="s2-field">Stem
            <select value={draft.voices[0] ?? ""} onChange={(event) => persist({ ...draft, voices: event.target.value ? [event.target.value, ...draft.voices.slice(1)] : draft.voices })}>
              <option value="">Kies een stem</option>
              {draft.characters.map((character) => <option key={character} value={character}>{character}</option>)}
            </select>
          </label>
          <p>{draft.summary}</p>
          <p>Muziek: {draft.music ?? "nog niet gekozen"}</p>
          <p>Stemmen: {draft.voices.length ? draft.voices.join(", ") : "nog niet gekozen"}</p>
          <p>Duur: {draft.durationSeconds ? `ongeveer ${draft.durationSeconds} seconden` : "nog niet gekozen"}</p>
          <p>Humor: {draft.humor ?? "nog niet gekozen"}</p>
          <p>Geschatte kosten: ${cost.usd.toFixed(2)} · {cost.hc} HC</p>
          <p>Productie starten vraagt eerst een aparte kostenbevestiging. Er start geen betaalde productie vanuit deze template.</p>
          <h2>Scènes</h2>
          {draft.scenes.map((scene, index) => (
            <fieldset key={scene.id}>
              <label className="s2-field">Actie<input value={scene.action} onChange={(event) => {
                const scenes = draft.scenes.map((item, itemIndex) => itemIndex === index ? { ...item, action: event.target.value } : item);
                persist({ ...draft, scenes });
              }} /></label>
              <label className="s2-field">Spreker<input value={scene.speaker ?? ""} onChange={(event) => {
                const scenes: ChatScene[] = draft.scenes.map((item, itemIndex) => itemIndex === index ? { ...item, speaker: event.target.value } : item);
                persist({ ...draft, scenes });
              }} /></label>
              <label className="s2-field">Zin<input value={scene.line ?? ""} onChange={(event) => {
                const scenes = draft.scenes.map((item, itemIndex) => itemIndex === index ? { ...item, line: event.target.value } : item);
                persist({ ...draft, scenes });
              }} /></label>
            </fieldset>
          ))}
          <h2>Nog nodig</h2>
          {(draft.missing.length ? draft.missing : preset.requiredUploads).map((item) => (
            <label key={item} className="s2-field">{item} · verplicht<input type="file" accept="image/*,video/*" onChange={(event) => void upload(item, event.target.files?.[0])} /></label>
          ))}
          {draft.uploads.length ? <ul>{draft.uploads.map((item) => <li key={item.assetId}>{item.field}: {item.fileName}</li>)}</ul> : null}
        </>
      ) : (
        <p>Er is nog geen gespreksconcept. Open eerst de Studio-chat.</p>
      )}
      <h2>Optionele uploads</h2>
      {preset.optionalUploads.map((item) => (
        <label key={item} className="s2-field">{item} · optioneel<input type="file" accept="image/*,video/*,audio/*" onChange={(event) => void upload(item, event.target.files?.[0])} /></label>
      ))}
      <label>
        <input type="checkbox" checked={costConfirmed} onChange={(event) => setCostConfirmed(event.target.checked)} />
        Ik bevestig de kosten.
      </label>
      <p>
        <button type="button" disabled={!costConfirmed || !draft} onClick={() => void startProduction()}>Productie starten</button>
      </p>
      {note ? <p>{note}</p> : null}
      <p><Link href="/studio/app">Terug naar de Studio-chat</Link></p>
    </main>
  );
}
