"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, useSyncExternalStore } from "react";
import { getMotionActionPreset, isMotionActionPresetId } from "@/lib/motion-action-presets";
import { resolvePresetInputConfigurationById } from "@/lib/motion-preset-input-config";

type Quote = { totalHc: number; operations: Array<{ action: string; hc: number }> };

const LABELS: Record<string, string> = {
  image: "Foto voorbereiden",
  motion: "Beweging",
  voice: "Naam roepen",
  ambience: "Publieksgeluid",
  shutter: "Camerageluid",
  music: "Muziek",
};

const COPY: Record<string, { title: string; text: string }> = {
  red_carpet_moment: {
    title: "Rode loper",
    text: "Loop als een ster over de rode loper, terwijl fotografen foto's maken en fans je toejuichen.",
  },
};

function CreativeScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const requested = params.get("preset") || "red_carpet_moment";
  const preset = isMotionActionPresetId(requested) ? getMotionActionPreset(requested) : null;
  const inputs = preset ? resolvePresetInputConfigurationById(preset.id) : null;
  const copy = COPY[requested] ?? {
    title: preset?.title ?? "Ervaring",
    text: preset?.userFacingDescription ?? "Kies een foto en maak de video.",
  };
  const draftKey = `hc-draft-name-${requested}`;
  const name = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("hc-draft-name", onStoreChange);
      return () => window.removeEventListener("hc-draft-name", onStoreChange);
    },
    () => window.sessionStorage.getItem(draftKey) ?? "",
    () => "",
  );
  function setName(value: string) {
    window.sessionStorage.setItem(draftKey, value);
    window.dispatchEvent(new Event("hc-draft-name"));
  }
  const [imageBase64, setImageBase64] = useState("");
  const [preview, setPreview] = useState("");
  const [reuseSounds, setReuseSounds] = useState(true);
  const [generateSounds, setGenerateSounds] = useState(false);
  const [includeMusic, setIncludeMusic] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteKey, setQuoteKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const inputKey = JSON.stringify({ requested, name, image: Boolean(imageBase64), reuseSounds, generateSounds, includeMusic });
  const quoteMatches = quote != null && quoteKey === inputKey;

  async function readFile(file: File) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    setImageBase64(btoa(binary));
    setPreview(URL.createObjectURL(file));
    setQuote(null);
  }

  function payload() {
    return {
      presetId: requested,
      name,
      imageBase64,
      reuseSounds,
      generateSounds,
      includeMusic,
    };
  }

  async function review() {
    setMessage("");
    const response = await fetch("/api/studio/creative-production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage: "quote", ...payload() }),
    });
    const body = await response.json();
    if (!response.ok || !body.quote) {
      setQuote(null);
      if (response.status === 401) {
        router.push(`/login?next=${encodeURIComponent(`/studio/creative?preset=${requested}`)}`);
        return;
      }
      setMessage("De prijs is nu niet beschikbaar.");
      return;
    }
    setQuote(body.quote);
    setQuoteKey(inputKey);
  }

  async function confirm() {
    if (!quoteMatches || !quote) return;
    setBusy(true);
    setMessage("Je foto wordt voorbereid. Daarna volgen scène, beweging en geluid.");
    const response = await fetch("/api/studio/creative-production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage: "confirm",
        confirmed: true,
        ...payload(),
        idempotencyKey: `studio2-${requested}-${name}-${imageBase64.length}-${reuseSounds}-${generateSounds}-${includeMusic}`,
      }),
    });
    const body = await response.json();
    setBusy(false);
    if (!response.ok) {
      setMessage(body.code === "REAL_PROVIDER_NOT_AUTHORIZED"
        ? "Echte productie staat op deze omgeving uit."
        : "De productie is niet gestart.");
      return;
    }
    router.push(`/studio/app/projects/${body.projectId}`);
  }

  if (!preset) {
    return (
      <main>
        <h1>Deze ervaring is niet beschikbaar</h1>
        <Link href="/studio/app/presets">Terug naar presets</Link>
      </main>
    );
  }

  return (
    <main>
      <p><Link href="/studio/app/presets?group=glamour">Beroemd & glamour</Link></p>
      <div className="s2-vis" style={{ height: 180, borderRadius: 16 }} aria-hidden />
      <h1>{copy.title}</h1>
      <p>{inputs?.intendedResult || copy.text}</p>
      {inputs ? (
        <ul>
          {inputs.slots.map((slot) => (
            <li key={slot.id}>
              {slot.required ? "Nodig" : "Optioneel"}: {slot.titleNl}. {slot.guidanceNl}
              {slot.id !== "primary" && slot.id !== "name" && slot.id !== "music" ? " Deze keuze wordt in deze productie nog niet uitgevoerd." : ""}
            </li>
          ))}
        </ul>
      ) : null}
      <h2>Jouw foto</h2>
      <label className="s2-drop">
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void readFile(file);
          }}
        />
        <span>{preview ? "Andere foto kiezen" : "Maak een foto of kies uit foto's"}</span>
      </label>
      {preview ? <div className="s2-preview" role="img" aria-label="Gekozen foto" style={{ height: 220, background: `center / cover no-repeat url(${preview})` }} /> : null}
      {preview ? (
        <div className="s2-actions">
          <button type="button" className="s2-quiet" onClick={() => { setPreview(""); setImageBase64(""); setQuote(null); }}>
            Foto verwijderen
          </button>
        </div>
      ) : null}
      <p className="s2-muted">Gebruik een scherpe foto waarop je gezicht goed te zien is.</p>
      <p className="s2-muted">Mijn personages en Mijn bibliotheek zijn in deze eerste ervaring nog niet gekoppeld.</p>
      <details>
        <summary>Meer personaliseren</summary>
        <label className="s2-field">
          Naam laten roepen
          <input value={name} onChange={(event) => { setName(event.target.value); setQuote(null); }} placeholder="Naam" />
        </label>
        <label className="s2-field">
          <span><input type="checkbox" checked={reuseSounds} onChange={(event) => { setReuseSounds(event.target.checked); setQuote(null); }} /> Publieksgeluid en camerageluiden</span>
        </label>
        <p className="s2-note">Deze geluiden zijn testgeluid, geen echte opname van een rode loper.</p>
        <label className="s2-field">
          <span><input type="checkbox" checked={generateSounds} onChange={(event) => { setGenerateSounds(event.target.checked); setQuote(null); }} /> Nieuwe geluiden maken</span>
        </label>
        <label className="s2-field">
          <span><input type="checkbox" checked={includeMusic} onChange={(event) => { setIncludeMusic(event.target.checked); setQuote(null); }} /> Muziek</span>
        </label>
        <p className="s2-muted">Eigen kleding, extra persoon, uitspraak en taal zijn in deze ervaring nog niet beschikbaar.</p>
      </details>
      <div className="s2-actions">
        <button type="button" className="s2-quiet" onClick={() => void review()}>Bekijk prijs</button>
        <button type="button" className="s2-primary" disabled={!quoteMatches || busy} onClick={() => void confirm()}>
          {quoteMatches && quote ? `Maken · ${quote.totalHc} HC` : "Maken"}
        </button>
      </div>
      {quoteMatches && quote ? (
        <>
          <p className="s2-price">Totaal {quote.totalHc} HC</p>
          <details>
            <summary>Prijsopbouw</summary>
            <ul>
              {quote.operations.map((row) => (
                <li key={row.action}>{LABELS[row.action] ?? row.action}: {row.hc} HC</li>
              ))}
            </ul>
          </details>
        </>
      ) : null}
      {busy ? <div className="s2-note" role="status">Bezig. De voortgang is nog niet in procenten beschikbaar.</div> : null}
      {message ? <p role="status">{message}</p> : null}
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p>Laden…</p>}>
      <CreativeScreen />
    </Suspense>
  );
}
