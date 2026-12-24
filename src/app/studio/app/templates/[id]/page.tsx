"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { studioPresetCards } from "@/lib/studio-preset-catalog";
import { activePresetHc } from "@/lib/studio-production-price-catalog";

type StoredTemplate = {
  title?: string;
  businessName?: string;
  files?: string[];
  uploads?: Array<{ field: string; assetId: string; fileName: string }>;
};

function isTextField(label: string): boolean {
  return /bedrijfsnaam|bedrijfsgegevens/i.test(label);
}

export default function PresetTemplatePage() {
  const params = useParams<{ id: string }>();
  const preset = studioPresetCards().find((item) => item.id === params.id);
  const storageKey = `hc-preset-template:${params.id}`;
  const [title, setTitle] = useState(preset?.title ?? "");
  const [businessName, setBusinessName] = useState("");
  const [files, setFiles] = useState<string[]>([]);
  const [uploads, setUploads] = useState<Array<{ field: string; assetId: string; fileName: string }>>([]);
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState("");
  const presetHc = activePresetHc(params.id);
  const guestBlocked = params.id === "business-series-guest";
  const [balance, setBalance] = useState<number | null>(null);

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

  async function upload(field: string, file: File | undefined) {
    if (!file) return;
    const form = new FormData();
    form.set("file", file);
    const response = await fetch("/api/studio/library/media", { method: "POST", body: form });
    const body = await response.json().catch(() => null) as { asset?: { id?: string; fileName?: string } } | null;
    if (!response.ok || !body?.asset?.id) {
      setNote("Upload is niet opgeslagen. Log in om bestanden te bewaren.");
      setFiles((current) => [...current, file.name]);
      return;
    }
    setUploads((current) => [...current.filter((item) => item.field !== field), { field, assetId: body.asset!.id!, fileName: body.asset!.fileName ?? file.name }]);
    setFiles((current) => [...current.filter((item) => item !== file.name), body.asset!.fileName ?? file.name]);
    setNote(`${field} is opgeslagen.`);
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
          : <label key={item} className="s2-upload">{item}<input type="file" accept="image/*,video/*" multiple onChange={(event) => void upload(item, event.target.files?.[0])} /></label>
      ))}
      <details className="s2-more">
        <summary>Optionele uploads</summary>
        {preset.optionalUploads.length === 0 ? <p>Geen optionele upload.</p> : preset.optionalUploads.map((item) => (
          <label key={item} className="s2-upload">{item}<input type="file" accept="image/*,video/*,audio/*" onChange={(event) => void upload(item, event.target.files?.[0])} /></label>
        ))}
      </details>
      {uploads.length || files.length ? (
        <ul>
          {(uploads.length ? uploads.map((item) => item.fileName) : files).map((file) => (
            <li key={file}>{file} <button type="button" className="s2-quiet" onClick={() => { setFiles((current) => current.filter((item) => item !== file)); setUploads((current) => current.filter((item) => item.fileName !== file)); }}>Verwijderen</button></li>
          ))}
        </ul>
      ) : null}
      <div className="s2-quote">
        <strong>Prijsvoorstel</strong>
        <p>{guestBlocked ? "Deze preset blijft geblokkeerd tot de kostprijs bekend is." : presetHc != null ? `${presetHc} HC` : "Live tarief volgt dezelfde actiecatalogus als de chat en de afschrijving."}</p>
        <p className="s2-muted">{presetHc == null && !guestBlocked ? "Introductieprijzen zijn voorbereid en nog niet actief." : null} Beschikbaar saldo: {balance == null ? "onbekend tot je bent ingelogd" : `${balance} HC`}.</p>
        <p className="s2-muted">Verwacht resterend saldo: {balance == null || presetHc == null ? "onbekend" : `${Math.max(0, balance - presetHc)} HC bij dit voorstel`}.</p>
      </div>
      <p className="s2-muted">Lokale tekst, volgorde en bestaande muziek zijn inbegrepen. Nieuwe AI-onderdelen kosten HC. Productie start pas na een zichtbare kostenbevestiging in de chat.</p>
      <div className="s2-actions">
        <button className="s2-quiet" type="button" onClick={() => { window.localStorage.setItem(storageKey, JSON.stringify({ title, businessName, files, uploads })); setSaved(true); }}>Opslaan</button>
        <Link className="s2-primary" href={`/studio/app?preset=${encodeURIComponent(preset.id)}`}>Verder in de Studio-chat</Link>
      </div>
      {saved ? <p>Template is lokaal opgeslagen en kan opnieuw worden geopend.</p> : null}
      {note ? <p>{note}</p> : null}
    </main>
  );
}
