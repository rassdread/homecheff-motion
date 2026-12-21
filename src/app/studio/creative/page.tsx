"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { useLocale } from "@/i18n/client";
import { LibraryPicker } from "@/components/studio-2/library-view";
import { getMotionActionPreset, isMotionActionPresetId } from "@/lib/motion-action-presets";
import { resolvePresetInputConfigurationById, type PresetInputSlot } from "@/lib/motion-preset-input-config";
import { fetchStudioCharacter } from "@/lib/studio-characters-client";
import { quoteMotion1080p } from "@/lib/studio-2-customer-prices";
import { isPersistedLibraryId, itemFitsRole, selectionReference, type LibraryItem, type LibraryPick } from "@/lib/studio-2-library";

type Quote = {
  totalHc: number;
  operations: Array<{ action: string; hc: number }>;
  method?: string;
  approvalRequired?: boolean;
  fingerprint?: string;
};

type PreparedScene = {
  projectId: string;
  sceneUrl: string;
  fingerprint: string;
  imageHc: number;
  motionHc: number;
};

function roleNote(role: string, en: boolean): string {
  if (role === "ENVIRONMENT_REFERENCE") return en ? "This photo stays the place." : "Deze foto blijft de omgeving.";
  if (role === "CLOTHING_REFERENCE") return en ? "This photo stays clothing and does not become a second person." : "Deze foto blijft kleding en wordt geen tweede persoon.";
  if (role === "SECONDARY_CHARACTER") return en ? "This stays another person." : "Dit blijft een ander persoon.";
  if (role === "PRODUCT_REFERENCE") return en ? "This stays the product." : "Dit blijft het product.";
  if (role === "LOGO_REFERENCE" || role === "BRAND_REFERENCE") return en ? "This stays the logo." : "Dit blijft het logo.";
  if (role === "REFERENCE_ONLY") return en ? "This stays a separate reference, for example a vehicle." : "Dit blijft een aparte verwijzing, bijvoorbeeld een voertuig.";
  return en ? "This does not become the start or end frame." : "Dit wordt niet het begin- of eindbeeld.";
}

const SLOT_EN: Record<string, string> = {
  primary: "Your photo",
  second: "Add another person",
  place: "Where does it take place?",
  clothing: "Your own outfit",
  product: "Which product do you want to show?",
  logo: "Which logo should stay the same?",
  name: "Name to call out",
};

const LABELS: Record<string, string> = {
  image: "Foto voorbereiden",
  motion: "Beweging",
  voice: "Naam roepen",
  ambience: "Publieksgeluid",
  shutter: "Camerageluid",
  music: "Muziek",
};

const COPY: Record<string, { nl: { title: string; text: string }; en: { title: string; text: string } }> = {
  red_carpet_moment: {
    nl: { title: "Rode loper moment", text: "Loop als een ster over de rode loper, terwijl fotografen foto's maken en fans je toejuichen." },
    en: { title: "Red carpet", text: "Walk the red carpet while photographers take pictures and fans cheer." },
  },
  score_goal: {
    nl: { title: "Zelf scoren", text: "Je loopt de bal op, schiet, en de bal gaat in het doel." },
    en: { title: "Score a goal", text: "You take the ball, shoot, and it goes into the goal." },
  },
};

function CreativeScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const [locale] = useLocale();
  const en = locale === "en";
  const say = (nl: string, english: string) => (en ? english : nl);
  const requested = params.get("preset") || "red_carpet_moment";
  const preset = isMotionActionPresetId(requested) ? getMotionActionPreset(requested) : null;
  const inputs = preset ? resolvePresetInputConfigurationById(preset.id) : null;
  const known = COPY[requested];
  const copy = known
    ? (en ? known.en : known.nl)
    : {
        title: preset?.title ?? say("Ervaring", "Experience"),
        text: preset?.userFacingDescription ?? say("Kies een foto en maak de video.", "Choose a photo and make the video."),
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
  const [picks, setPicks] = useState<LibraryPick[]>([]);
  const [pickerSlot, setPickerSlot] = useState<PresetInputSlot | null>(null);
  const [reuseSounds, setReuseSounds] = useState(true);
  const [generateSounds, setGenerateSounds] = useState(false);
  const [includeMusic, setIncludeMusic] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteKey, setQuoteKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [sceneApproved, setSceneApproved] = useState(false);
  const [prepared, setPrepared] = useState<PreparedScene | null>(null);
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [correction, setCorrection] = useState("");
  const [correcting, setCorrecting] = useState(false);
  const [reuseSceneId, setReuseSceneId] = useState("");
  const references = picks
    .map(selectionReference)
    .filter((ref) => isPersistedLibraryId(ref.id));
  const characterRefs = references.filter((ref) => ref.kind === "character");
  const characterReady = characterRefs.length >= 1;
  const canStart = Boolean(imageBase64) || characterReady;
  const portraitPreview = picks.find((pick) => pick.role === "PRIMARY_CHARACTER")?.item.previewUrl ?? preview;
  const inputKey = JSON.stringify({ requested, name, image: Boolean(imageBase64), references, reuseSounds, generateSounds, includeMusic, reuseSceneId });
  const quoteMatches = quote != null && quoteKey === inputKey;
  const localQuote = quoteMotion1080p(8);

  async function readFile(file: File) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    setImageBase64(btoa(binary));
    setPreview(URL.createObjectURL(file));
    setQuote(null);
  }

  useEffect(() => {
    const characterId = params.get("characterId");
    if (!characterId) return;
    let gone = false;
    void fetchStudioCharacter(characterId).then((res) => {
      if (gone || !res.ok) return;
      const row = res.data.character;
      const item: LibraryItem = {
        key: `character:${row.id}`,
        kind: "character",
        id: row.id,
        name: row.name,
        previewUrl: row.referenceImageUrl,
        categoryId: "personages",
      };
      setPicks((prev) => (prev.some((pick) => pick.slotId === "primary") ? prev : [...prev, { slotId: "primary", role: "PRIMARY_CHARACTER", item }]));
    });
    return () => {
      gone = true;
    };
  }, [params]);

  function payload() {
    return {
      presetId: requested,
      name,
      imageBase64,
      references,
      reuseSounds,
      generateSounds,
      includeMusic,
      productionClothing: characterRefs[0]
        ? window.sessionStorage.getItem(`hc-scene-look-${characterRefs[0].id}`) ?? ""
        : "",
      correctionNote: correction,
      reuseSceneProjectId: reuseSceneId,
    };
  }

  useEffect(() => {
    const pending = window.sessionStorage.getItem(`hc-pending-scene-${requested}`);
    const approved = window.sessionStorage.getItem(`hc-approved-scene-${requested}`);
    let gone = false;
    void (async () => {
      await Promise.resolve();
      if (gone) return;
      if (approved) setReuseSceneId(approved);
      if (!pending) return;
      const response = await fetch(`/api/studio/creative-production?projectId=${encodeURIComponent(pending)}`);
      const body = await response.json();
      if (gone || body.sceneDecision !== "pending" || !body.sceneUrl) return;
      setPrepared({
        projectId: body.projectId,
        sceneUrl: body.sceneUrl,
        fingerprint: body.fingerprint,
        imageHc: 12,
        motionHc: 80,
      });
      setMessage("Je scène staat nog klaar. Beweging is nog niet gestart.");
    })();
    return () => {
      gone = true;
    };
  }, [requested]);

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
    setQuote({ ...body.quote, method: body.method, approvalRequired: body.approvalRequired, fingerprint: body.fingerprint });
    setQuoteKey(inputKey);
    setPrepared(null);
    setSceneApproved(!body.approvalRequired);
  }

  async function prepareScene() {
    if (!quoteMatches || !quote?.fingerprint) return;
    setBusy(true);
    setMessage("De scène wordt gemaakt. Beweging start nog niet.");
    const response = await fetch("/api/studio/creative-production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage: "prepare",
        confirmed: true,
        ...payload(),
        fingerprint: quote.fingerprint,
        correctionNote: correction,
        idempotencyKey: `scene-${quote.fingerprint}-${correction.length}-${imageBase64.length}`,
      }),
    });
    const body = await response.json();
    setBusy(false);
    if (!response.ok) {
      setMessage("De scène is niet gemaakt. Er is geen beweging gestart.");
      return;
    }
    setPrepared({
      projectId: body.projectId,
      sceneUrl: body.sceneUrl,
      fingerprint: body.fingerprint,
      imageHc: body.imageHc,
      motionHc: body.motionHc,
    });
    window.sessionStorage.setItem(`hc-pending-scene-${requested}`, body.projectId);
    setCorrecting(false);
    setMessage("Klopt je scène? Beweging start pas als je deze scène gebruikt.");
  }

  async function rejectScene() {
    if (!prepared) {
      setQuote(null);
      setMessage("De scène is niet gebruikt. Er is niets gegenereerd.");
      return;
    }
    await fetch("/api/studio/creative-production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage: "reject", projectId: prepared.projectId, fingerprint: prepared.fingerprint }),
    });
    window.sessionStorage.removeItem(`hc-pending-scene-${requested}`);
    setPrepared(null);
    setSceneApproved(false);
    setMessage(`De scène is niet gebruikt. De voorbereiding van ${prepared.imageHc} HC blijft gelden. Beweging is niet gestart.`);
  }

  async function acceptScene() {
    if (!prepared) return;
    setBusy(true);
    const approved = await fetch("/api/studio/creative-production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage: "approve",
        projectId: prepared.projectId,
        fingerprint: prepared.fingerprint,
        correctionNote: correction,
      }),
    });
    if (!approved.ok) {
      setBusy(false);
      setMessage("Deze goedkeuring hoort niet meer bij de gekozen foto's. Bekijk de prijs opnieuw.");
      return;
    }
    const response = await fetch("/api/studio/creative-production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage: "resume", projectId: prepared.projectId }),
    });
    const body = await response.json();
    setBusy(false);
    if (!response.ok) {
      setMessage("Beweging is niet gestart.");
      return;
    }
    window.sessionStorage.removeItem(`hc-pending-scene-${requested}`);
    window.sessionStorage.setItem(`hc-approved-scene-${requested}`, prepared.projectId);
    router.push(`/studio/app/projects/${body.projectId}`);
  }

  async function confirm() {
    if (!quoteMatches || !quote || !sceneApproved) return;
    setBusy(true);
    setMessage("Je foto wordt voorbereid. Daarna volgen scène, beweging en geluid.");
    const response = await fetch("/api/studio/creative-production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage: "confirm",
        confirmed: true,
        ...payload(),
        idempotencyKey: `studio2-${requested}-${name}-${imageBase64.length}-${characterRefs.map((ref) => ref.id).join(",")}-${reuseSounds}-${generateSounds}-${includeMusic}`,
      }),
    });
    const body = await response.json();
    setBusy(false);
    if (!response.ok) {
      setMessage(body.code === "REAL_PROVIDER_NOT_AUTHORIZED"
        ? "Echte productie staat op deze omgeving uit."
        : body.code === "LIBRARY_REFERENCE_NOT_READY"
          ? "Die combinatie start nog geen productie."
          : body.code === "CHARACTER_PORTRAIT_NOT_LOCAL"
            ? "Dit portret staat niet als lokaal bestand klaar."
            : "De productie is niet gestart.");
      return;
    }
    router.push(`/studio/app/projects/${body.projectId}`);
  }

  if (!preset) {
    return (
      <main>
        <h1>{say("Deze ervaring is niet beschikbaar", "This experience is not available")}</h1>
      </main>
    );
  }

  return (
    <main>
      <h1>{copy.title}</h1>
      <p>{inputs?.intendedResult || copy.text}</p>
      {inputs ? (
        <div className="s2-stack">
          {inputs.slots.filter((slot) => slot.required && slot.accept !== "text").map((slot) => {
            const pick = picks.find((row) => row.slotId === slot.id);
            const canBrowse = slot.sources.some((source) => source === "library" || source === "characters" || source === "locations" || source === "products" || source === "brand" || source === "audio");
            return (
              <section key={slot.id}>
                <h2>{en ? (slot.id === "place" && preset.category === "sports" ? "Where do you want to play?" : slot.id === "clothing" && preset.category === "sports" ? "Your own kit" : (SLOT_EN[slot.id] ?? slot.titleNl)) : slot.titleNl}</h2>
                <p className="s2-muted">{say("Nodig.", "Required.")} {slot.guidanceNl}</p>
                {pick ? (
                  <div className="s2-row">
                    <span>{pick.item.name}</span>
                    <button type="button" className="s2-quiet" onClick={() => setPickerSlot(slot)}>{say("Vervangen", "Replace")}</button>
                    <button type="button" className="s2-quiet" onClick={() => { setPicks((prev) => prev.filter((row) => row.slotId !== slot.id)); if (slot.id === "primary") { setPreview(""); setImageBase64(""); } setQuote(null); }}>{say("Weg", "Remove")}</button>
                  </div>
                ) : null}
                {pick?.item.previewUrl && pick.item.kind !== "audio" ? <div className="s2-preview" role="img" aria-label={pick.item.name} style={{ height: 160, background: `center / cover no-repeat url(${pick.item.previewUrl})` }} /> : null}
                {canBrowse ? <button type="button" className="s2-quiet" onClick={() => setPickerSlot(slot)}>{say("Uit mijn bibliotheek", "From my library")}</button> : null}
                {!pick && slot.sources.some((source) => source === "file" || source === "gallery" || source === "camera") ? (
                  <label className="s2-drop">
                    <input type="file" accept={slot.accept === "audio" ? "audio/*" : "image/*"} capture={slot.sources.includes("camera") ? "user" : undefined} onChange={(event) => { const file = event.target.files?.[0]; if (file) void readFile(file); }} />
                    <span>{preview ? say("Andere foto kiezen", "Choose another photo") : say("Maak een foto of kies uit foto's", "Take a photo or choose one")}</span>
                  </label>
                ) : null}
                {preview && !pick && (slot.id === "primary" || slot.required) ? <div className="s2-preview" role="img" aria-label="Gekozen foto" style={{ height: 220, background: `center / cover no-repeat url(${preview})` }} /> : null}
              </section>
            );
          })}
          <details>
            <summary>{say("Meer toevoegen", "Add more")}</summary>
            {inputs.slots.filter((slot) => !slot.required && slot.accept !== "text").map((slot) => {
              const pick = picks.find((row) => row.slotId === slot.id);
              const canBrowse = slot.sources.some((source) => source === "library" || source === "characters" || source === "locations" || source === "products" || source === "brand" || source === "audio");
              return (
                <section key={slot.id}>
                  <h2>{en ? (slot.id === "place" && preset.category === "sports" ? "Where do you want to play?" : slot.id === "clothing" && preset.category === "sports" ? "Your own kit" : (SLOT_EN[slot.id] ?? slot.titleNl)) : slot.titleNl}</h2>
                  <p className="s2-muted">{slot.guidanceNl.startsWith("Optioneel") ? slot.guidanceNl : `${say("Optioneel.", "Optional.")} ${slot.guidanceNl}`}</p>
                  {pick ? (
                    <div className="s2-row">
                      <span>{pick.item.name}</span>
                      <button type="button" className="s2-quiet" onClick={() => setPickerSlot(slot)}>{say("Vervangen", "Replace")}</button>
                      <button type="button" className="s2-quiet" onClick={() => { setPicks((prev) => prev.filter((row) => row.slotId !== slot.id)); setQuote(null); }}>{say("Weg", "Remove")}</button>
                    </div>
                  ) : null}
                  {pick?.item.previewUrl && pick.item.kind !== "audio" ? <div className="s2-preview" role="img" aria-label={pick.item.name} style={{ height: 160, background: `center / cover no-repeat url(${pick.item.previewUrl})` }} /> : null}
                  {canBrowse ? <button type="button" className="s2-quiet" onClick={() => setPickerSlot(slot)}>{say("Uit mijn bibliotheek", "From my library")}</button> : null}
                  {!pick && slot.sources.some((source) => source === "file" || source === "gallery" || source === "camera" || source === "audio") ? (
                    <label className="s2-drop">
                      <input type="file" accept={slot.accept === "audio" ? "audio/*" : "image/*"} onChange={(event) => { const file = event.target.files?.[0]; if (file) void readFile(file); }} />
                      <span>{say("Bestand kiezen", "Choose a file")}</span>
                    </label>
                  ) : null}
                  <p className="s2-muted">{roleNote(slot.role, en)}</p>
                </section>
              );
            })}
          </details>
        </div>
      ) : null}
      {characterReady ? <p className="s2-note">Het opgeslagen portret wordt gebruikt. Kiezen zelf kost geen HC.</p> : <p className="s2-muted">Gebruik een scherpe foto waarop je gezicht goed te zien is.</p>}
      <details>
        <summary>{say("Personaliseer", "Personalise")}</summary>
        {inputs?.slots.some((slot) => slot.id === "name") ? (
        <label className="s2-field">
          Naam laten roepen
          <input value={name} onChange={(event) => { setName(event.target.value); setQuote(null); }} placeholder="Naam" />
        </label>
        ) : null}
        <label className="s2-field">
          <span><input type="checkbox" checked={reuseSounds} onChange={(event) => { setReuseSounds(event.target.checked); setQuote(null); }} /> Publieksgeluid en camerageluiden</span>
        </label>
        <label className="s2-field">
          <span><input type="checkbox" checked={generateSounds} onChange={(event) => { setGenerateSounds(event.target.checked); setQuote(null); }} /> Nieuwe geluiden maken</span>
        </label>
        <label className="s2-field">
          <span><input type="checkbox" checked={includeMusic} onChange={(event) => { setIncludeMusic(event.target.checked); setQuote(null); }} /> Muziek</span>
        </label>
      </details>
      <p className="s2-price">{say("Geschatte kosten", "Estimated cost")}: ${localQuote.providerUsd.toFixed(2)} · {localQuote.technicalHc} HC</p>
      <div className="s2-actions">
        <button type="button" className="s2-quiet" onClick={() => void review()}>{say("Bekijk prijs", "See price")}</button>
        <button type="button" className="s2-primary" disabled={!quoteMatches || busy || !canStart || (quote?.approvalRequired ? Boolean(prepared) : !sceneApproved)} onClick={() => void (quote?.approvalRequired ? prepareScene() : confirm())}>
          {quoteMatches && quote?.approvalRequired ? `Scène maken · ${quote.operations.find((row) => row.action === "image")?.hc ?? 0} HC` : quoteMatches && quote ? `Maken · ${quote.totalHc} HC` : "Maken"}
        </button>
      </div>
      {prepared ? (
        <section className="s2-sheet" aria-label="Klopt je scène?">
          <h2 className="s2-lib-title">Klopt je scène?</h2>
          <div className="s2-compare">
            <div className="s2-preview" role="img" aria-label={compareOriginal ? "Je foto" : "Voorbereide scène"} style={{ height: 220, background: `center / cover no-repeat url(${compareOriginal ? portraitPreview || prepared.sceneUrl : prepared.sceneUrl})` }} />
            {portraitPreview ? <div className="s2-preview s2-compare-second" role="img" aria-label="Personage" style={{ height: 220, background: `center / cover no-repeat url(${portraitPreview})` }} /> : null}
          </div>
          <div className="s2-actions">
            <button type="button" className="s2-quiet" onClick={() => setCompareOriginal((value) => !value)}>Vergelijk met je foto</button>
          </div>
          <p className="s2-muted">Scène gemaakt. {prepared.imageHc} HC gebruikt. Beweging maken kost {prepared.motionHc} HC. Samen {prepared.imageHc + prepared.motionHc} HC. Afwijzen start geen beweging.</p>
          <div className="s2-actions">
            {["Gezicht", "Haar", "Kleding", "Accessoires", "Houding", "Omgeving", "Verkeerd personage", "Persoon dubbel in beeld", "Ander personage", "Overig"].map((label) => (
              <button key={label} type="button" className="s2-quiet" onClick={() => setCorrection((value) => value.includes(label) ? value : `${value} ${label}`.trim())}>{label}</button>
            ))}
          </div>
          <label className="s2-field">
            Aanpassen
            <input value={correction} onChange={(event) => setCorrection(event.target.value)} placeholder="Bijvoorbeeld: behoud de langere dreadlocks." />
          </label>
          <div className="s2-actions">
            <button type="button" className="s2-primary" disabled={busy} onClick={() => void acceptScene()}>Gebruik deze scène</button>
            <button type="button" className="s2-quiet" onClick={() => setCorrecting(true)}>Aanpassen</button>
            <button type="button" className="s2-quiet" onClick={() => void rejectScene()}>Niet gebruiken</button>
          </div>
          {correcting ? (
            <div className="s2-actions">
              <p className="s2-muted">Een nieuwe scène kost opnieuw {prepared.imageHc} HC. De huidige scène blijft staan tot je dat bevestigt.</p>
              <button type="button" className="s2-primary" disabled={busy || correction.trim().length === 0} onClick={() => void prepareScene()}>Nieuwe scène · {prepared.imageHc} HC</button>
              <button type="button" className="s2-quiet" onClick={() => setCorrecting(false)}>Terug</button>
            </div>
          ) : null}
        </section>
      ) : null}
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
      {pickerSlot ? (
        <LibraryPicker
          role={pickerSlot.role}
          locale={locale}
          onClose={() => setPickerSlot(null)}
          onUse={(item: LibraryItem) => {
            if (!itemFitsRole(item, pickerSlot.role)) return;
            setPicks((prev) => [...prev.filter((row) => row.slotId !== pickerSlot.id), { slotId: pickerSlot.id, role: pickerSlot.role, item }]);
            if (pickerSlot.id === "primary") {
              setImageBase64("");
              setPreview(item.previewUrl ?? "");
            }
            setQuote(null);
            setPickerSlot(null);
          }}
        />
      ) : null}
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
