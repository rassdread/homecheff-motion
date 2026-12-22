"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { studioPresetCards } from "@/lib/studio-preset-catalog";
import { quoteAllPresets } from "@/lib/studio-commercial-quote";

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
  const quote = quoteAllPresets().find((row) => row.id === params.id);
  const [balance, setBalance] = useState<number | null>(null);

  useEffect(() => {
    void fetch("/api/me/studio-account?view=summary", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const body = await response.json() as { wallet?: { balance?: number }; account?: { credits?: number } };
        const next = body.wallet?.balance ?? body.account?.credits;
        if (typeof next === "number") setBalance(next);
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
    <main>
      <h1>{preset.title}</h1>
      <p>{preset.description}</p>
      <p>Deze template is geopend met de gekozen preset. Vul de uploads in. Er start geen betaalde render.</p>
      <label className="s2-field">Titel<input value={title} onChange={(event) => setTitle(event.target.value)} /></label>
      <h2>Verplichte uploads</h2>
      {preset.requiredUploads.length === 0 ? <p>Geen verplichte upload voor deze template.</p> : preset.requiredUploads.map((item) => (
        isTextField(item)
          ? <label key={item} className="s2-field">{item} · verplicht<input value={businessName} onChange={(event) => setBusinessName(event.target.value)} /></label>
          : <label key={item} className="s2-field">{item} · verplicht<input type="file" accept="image/*,video/*" multiple onChange={(event) => void upload(item, event.target.files?.[0])} /></label>
      ))}
      <h2>Optionele uploads</h2>
      {preset.optionalUploads.length === 0 ? <p>Geen optionele upload.</p> : preset.optionalUploads.map((item) => (
        <label key={item} className="s2-field">{item} · optioneel<input type="file" accept="image/*,video/*,audio/*" onChange={(event) => void upload(item, event.target.files?.[0])} /></label>
      ))}
      {uploads.length || files.length ? (
        <ul>
          {(uploads.length ? uploads.map((item) => item.fileName) : files).map((file) => (
            <li key={file}>{file} <button type="button" onClick={() => { setFiles((current) => current.filter((item) => item !== file)); setUploads((current) => current.filter((item) => item.fileName !== file)); }}>Verwijderen</button></li>
          ))}
        </ul>
      ) : null}
      <p>Inbegrepen: lokale tekst, volgorde en bestaande muziek. Nieuwe AI-onderdelen kosten HC.</p>
      <p>Prijsvoorstel, nog niet actief als tarief: {quote ? `${quote.advisedHc} HC · circa €${quote.indicativeEur.toFixed(2)}` : "onbekend"}.</p>
      <p>Bandbreedte providerkosten: {quote ? `$${quote.realisticUsd.toFixed(2)} realistisch tot $${quote.conservativeUsd.toFixed(2)} conservatief` : "onbekend"}.</p>
      <p>Beschikbaar saldo: {balance == null ? "onbekend tot je bent ingelogd" : `${balance} HC`}.</p>
      <p>Verwacht resterend saldo: {balance == null || !quote ? "onbekend" : `${Math.max(0, balance - quote.advisedHc)} HC bij dit voorstel`}.</p>
      <p>Bij een mislukte generatie wordt doorgaans teruggeboekt wanneer Studio de taak als mislukt markeert. Een onbekende providerstatus start geen tweede betaalde poging.</p>
      <p>
        <button type="button" onClick={() => { window.localStorage.setItem(storageKey, JSON.stringify({ title, businessName, files, uploads })); setSaved(true); }}>Opslaan</button>
      </p>
      {saved ? <p>Template is lokaal opgeslagen en kan opnieuw worden geopend.</p> : null}
      {note ? <p>{note}</p> : null}
      <p><Link className="s2-primary" href={`/studio/app?preset=${encodeURIComponent(preset.id)}`}>Verder in de Studio-chat</Link></p>
      <p>Productie start pas na een zichtbare kostenbevestiging in de chat.</p>
    </main>
  );
}
