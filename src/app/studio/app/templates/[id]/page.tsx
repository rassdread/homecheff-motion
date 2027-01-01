"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LibraryPicker } from "@/components/studio-2/library-view";
import { useLocale } from "@/i18n/client";
import { fetchAuthSessionJson } from "@/lib/auth-session-client";
import { bindStudioOwnerId } from "@/lib/studio-chat-production-draft";
import { uploadStudioLibraryMedia } from "@/lib/studio-chat-upload";
import { studioPresetCards } from "@/lib/studio-preset-catalog";
import { presetChatHandoff, presetUploadFieldKinds, startPresetChat, type PresetChatAsset, type PresetUpload } from "@/lib/studio-preset-chat-handoff";
import { presetOrderSummary, studioPresetIsComingSoon, studioPresetProposal } from "@/lib/studio-preset-proposal";
import { studioLibraryThumbUrl } from "@/lib/studio-library-thumb";

type StoredTemplate = {
  title?: string;
  businessName?: string;
  files?: string[];
  uploads?: PresetUpload[];
};

function isTextField(label: string): boolean {
  return /bedrijfsnaam|bedrijfsgegevens/i.test(label);
}

export default function PresetTemplatePage() {
  const params = useParams<{ id: string }>();
  return <PresetTemplate key={params.id} id={params.id} />;
}

function PresetTemplate({ id }: { id: string }) {
  const router = useRouter();
  const [locale] = useLocale();
  const en = locale === "en";
  const preset = studioPresetCards().find((item) => item.id === id);
  const storageKey = `hc-preset-template:${id}`;
  const [title, setTitle] = useState(preset?.title ?? "");
  const [businessName, setBusinessName] = useState("");
  const [files, setFiles] = useState<string[]>([]);
  const [uploads, setUploads] = useState<PresetUpload[]>([]);
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState("");
  const [picking, setPicking] = useState<string | null>(null);
  const [pendingUploads, setPendingUploads] = useState(0);
  const [continuing, setContinuing] = useState(false);
  const presetPlan = studioPresetProposal(id);
  const comingSoon = studioPresetIsComingSoon(id);
  const [balance, setBalance] = useState<number | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadMeta, setUploadMeta] = useState<{ name: string; size: number; state: "uploading" | "processing" | "ready" | "failed" } | null>(null);

  useEffect(() => {
    void fetch("/api/me/hc-wallet", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const body = await response.json() as { availableHc?: number | null };
        if (typeof body.availableHc === "number") setBalance(body.availableHc);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as StoredTemplate;
      queueMicrotask(() => {
        if (parsed.title) setTitle(parsed.title);
        if (parsed.businessName) setBusinessName(parsed.businessName);
        if (parsed.files) setFiles(parsed.files);
        if (parsed.uploads) setUploads(parsed.uploads);
      });
    } catch {
      /* a broken local draft stays unused */
    }
  }, [storageKey]);

  async function upload(field: string, selected: File[]) {
    if (!selected.length) return;
    setPendingUploads((current) => current + 1);
    setNote(en ? "Saving selected files…" : "Geselecteerde bestanden opslaan…");
    const errors: string[] = [];
    for (const file of selected) {
      setUploadMeta({ name: file.name, size: file.size, state: "uploading" });
      try {
        const asset = await uploadStudioLibraryMedia(file, (percentage) => {
          setUploadProgress(Math.round(percentage));
          setUploadMeta({ name: file.name, size: file.size, state: percentage >= 100 ? "processing" : "uploading" });
        }, en);
        const item = { field, assetId: asset.id, fileName: file.name };
        setUploads((current) => {
          const next = current.some((row) => row.assetId === item.assetId && row.field === field) ? current : [...current, item];
          window.localStorage.setItem(storageKey, JSON.stringify({ title, businessName, files, uploads: next }));
          return next;
        });
        setUploadMeta({ name: file.name, size: file.size, state: "ready" });
      } catch {
        errors.push(file.name);
        setUploadMeta({ name: file.name, size: file.size, state: "failed" });
      }
    }
    setPendingUploads((current) => current - 1);
    setUploadProgress(null);
    setNote(errors.length ? `${en ? "Could not save" : "Opslaan is niet gelukt voor"}: ${errors.join(", ")}.` : en ? "Files saved." : "Bestanden opgeslagen.");
  }

  async function continueInChat(personalize = false) {
    if (!preset || continuing || pendingUploads) return;
    setContinuing(true);
    try {
      const { user } = await fetchAuthSessionJson({ force: true });
      if (!user?.isActive) throw new Error(en ? "Sign in to continue in Studio chat." : "Log in om verder te gaan in de Studio-chat.");
      const assets = await Promise.all([...new Set(uploads.map((item) => item.assetId))].map(async (assetId) => {
        const response = await fetch(`/api/studio/library/assets/${encodeURIComponent(assetId)}`, { cache: "no-store" });
        if (response.ok) {
          const { asset } = await response.json() as { asset?: PresetChatAsset & { ownerId?: string } };
          return asset?.id === assetId && asset.ownerId === user.id ? asset : null;
        }
        const character = await fetch(`/api/studio/characters/${encodeURIComponent(assetId)}`, { cache: "no-store" });
        if (!character.ok) return null;
        const body = await character.json() as { character?: { id?: string; name?: string; ownerId?: string }; id?: string; name?: string; ownerId?: string };
        const row = body.character ?? body;
        return row.id === assetId ? { id: assetId, title: row.name || assetId, mimeType: "image/png", kind: "character" as const } : null;
      }));
      const handoff = presetChatHandoff({ preset, title, businessName, uploads, assets: assets.filter((asset) => asset !== null), en, personalize });
      if (!handoff) throw new Error(en ? "A selected file is no longer available or does not match the field. Remove or replace it to continue." : "Een geselecteerd bestand is niet meer beschikbaar of past niet bij het veld. Verwijder of vervang het om verder te gaan.");
      bindStudioOwnerId(user.id);
      router.push(startPresetChat(handoff));
    } catch (error) {
      setContinuing(false);
      setNote(error instanceof Error ? error.message : en ? "Studio chat could not be opened." : "De Studio-chat kon niet worden geopend.");
    }
  }

  function uploadField(field: string) {
    const kinds = presetUploadFieldKinds(field);
    return (
      <div key={field} className="s2-stack">
        <label className="s2-upload">{field}<input type="file" accept={kinds.map((kind) => `${kind}/*`).join(",")} multiple disabled={continuing} onChange={(event) => {
          const selected = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          void upload(field, selected);
        }} /></label>
        <button type="button" className="s2-quiet" disabled={continuing} onClick={() => setPicking(field)}>
          {en ? `Choose from library: ${field}` : `Kies uit bibliotheek: ${field}`}
        </button>
        {uploads.filter((item) => item.field === field).map((item) => (
          <p key={`${item.field}:${item.assetId}`} className="s2-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={studioLibraryThumbUrl(item.kind === "character" ? `/api/studio/characters/${encodeURIComponent(item.assetId)}/media?kind=portrait` : `/api/studio/library/media/${encodeURIComponent(item.assetId)}`) ?? ""} alt="" width={72} height={72} style={{ objectFit: "contain", background: "#eef6ef" }} />
            {item.fileName}{" "}
            <button type="button" className="s2-quiet" disabled={continuing} onClick={() => {
              setUploads((current) => current.filter((row) => row.assetId !== item.assetId || row.field !== item.field));
              setFiles((current) => current.filter((name) => name !== item.fileName));
            }}>{en ? "Remove" : "Verwijderen"}</button>
          </p>
        ))}
      </div>
    );
  }

  if (!preset) {
    return (
      <main>
        <h1>Deze template is niet beschikbaar</h1>
        <Link href="/studio/app/presets?group=all">Alle presets</Link>
      </main>
    );
  }
  return (
    <main className="s2-template">
      {preset.previewUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="s2-template-preview" src={preset.previewUrl} alt="" />
      ) : null}
      <h1>{preset.title}</h1>
      <p className="s2-lead">{preset.description}</p>
      <p className="s2-muted">Vul de uploads in. Er start geen betaalde render.</p>
      <label className="s2-field">Titel<input value={title} onChange={(event) => setTitle(event.target.value)} /></label>
      <h2>Verplichte uploads</h2>
      {preset.requiredUploads.length === 0 ? <p>Geen verplichte upload voor deze template.</p> : preset.requiredUploads.map((item) => (
        isTextField(item)
          ? <label key={item} className="s2-upload">{item}<input value={businessName} onChange={(event) => setBusinessName(event.target.value)} /></label>
          : uploadField(item)
      ))}
      <details className="s2-more">
        <summary>Optionele uploads</summary>
        {preset.optionalUploads.filter((field) => !preset.requiredUploads.includes(field)).length === 0 ? <p>Geen optionele upload.</p> : preset.optionalUploads.filter((field) => !preset.requiredUploads.includes(field)).map(uploadField)}
      </details>
      {uploadMeta ? <p role="status">{uploadMeta.name} · {(uploadMeta.size / 1024).toFixed(0)} KB · {uploadMeta.state === "uploading" ? `${en ? "Uploading" : "Uploaden"} ${uploadProgress ?? 0}%` : uploadMeta.state === "processing" ? (en ? "Processing" : "Verwerken") : uploadMeta.state === "ready" ? (en ? "Ready" : "Gereed") : (en ? "Failed" : "Mislukt")}</p> : null}
      <div className="s2-quote">
        <strong>Prijsvoorstel</strong>
        <p>{comingSoon ? (en ? "Coming soon. This preset cannot be ordered yet." : "Binnenkort beschikbaar. Deze preset kan nog niet besteld worden.") : presetPlan ? presetOrderSummary(presetPlan, en) : null}</p>
        <p className="s2-muted">{en ? "The chat shows the final HC price before you confirm." : "De chat toont de definitieve HC-prijs voordat je bevestigt."} {en ? "Balance" : "Beschikbaar saldo"}: {balance == null ? (en ? "unknown until you sign in" : "onbekend tot je bent ingelogd") : `${balance} HC`}.</p>
      </div>
      <p className="s2-muted">Lokale tekst, volgorde en bestaande muziek zijn inbegrepen. Nieuwe AI-onderdelen kosten HC. Productie start pas na een zichtbare kostenbevestiging in de chat.</p>
      <div className="s2-actions">
        <button className="s2-quiet" type="button" disabled={pendingUploads > 0 || continuing} onClick={() => { window.localStorage.setItem(storageKey, JSON.stringify({ title, businessName, files, uploads })); setSaved(true); }}>Opslaan</button>
        <button className="s2-primary" type="button" disabled={pendingUploads > 0 || continuing || comingSoon} onClick={() => void continueInChat(false)}>{en ? "Make with defaults" : "Direct maken"}</button>
        <button className="s2-quiet" type="button" disabled={pendingUploads > 0 || continuing || comingSoon} onClick={() => void continueInChat(true)}>{en ? "Personalise in chat" : "Personaliseren in de chat"}</button>
      </div>
      {saved ? <p>Template is lokaal opgeslagen en kan opnieuw worden geopend.</p> : null}
      {note ? <p role="status">{note}</p> : null}
      {picking ? (
        <LibraryPicker role="REFERENCE_ONLY" locale={locale}
          selectedIds={uploads.filter((item) => item.field === picking).map((item) => item.assetId)}
          acceptItem={(item) => {
            const kinds = presetUploadFieldKinds(picking);
            if (item.kind === "character" && kinds.includes("image") && /foto|personage/i.test(picking)) return Boolean(item.previewUrl);
            if (/foto|personage/i.test(picking)) return item.kind === "image" && item.categoryId !== "merk";
            return (item.kind === "image" || item.kind === "video" || item.kind === "audio") && kinds.includes(item.kind);
          }}
          onClose={() => setPicking(null)}
          onUse={(item) => {
            const mediaId = item.id;
            setUploads((current) => current.some((row) => row.field === picking && row.assetId === mediaId)
              ? current.filter((row) => row.field !== picking || row.assetId !== mediaId)
              : [...current, { field: picking, assetId: mediaId, fileName: item.name, kind: item.kind === "character" ? "character" : undefined }]);
          }}
        />
      ) : null}
    </main>
  );
}
