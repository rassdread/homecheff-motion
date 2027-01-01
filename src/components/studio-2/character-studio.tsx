"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";
import { postWizardImageUpload } from "@/lib/instant-image-upload-client";
import {
  CHARACTER_VOICE_CHOICES,
  activeCharacterReferences,
  attachCharacterReference,
  characterReadiness,
  parseCharacterLooks,
  serializeCharacterLooks,
  pronunciationNote,
  readExtraReference,
  readPronunciation,
  referenceNoteWithExtra,
  upsertCharacterLook,
} from "@/lib/studio-2-character";
import { StudioAccessNotice } from "@/components/studio-2/studio-access-notice";
import { studioAccessProblem, studioLoginHref, type StudioAccessProblem } from "@/lib/studio-2-access";
import { createStudioCharacterApi, fetchStudioCharacter, fetchStudioCharacters, updateStudioCharacterApi } from "@/lib/studio-characters-client";
import { customerSpeechStyle } from "@/lib/studio-character-speech-style";
import { collectIdentityVariants } from "@/lib/studio-character-identity-variants";
import { studioLibraryThumbUrl } from "@/lib/studio-library-thumb";
import type { StudioCharacterRole } from "@/lib/studio-character-roles";
import type { StudioCharacterDetail, StudioCharacterListItem } from "@/types/studio-api";

function label(locale: string, nl: string, en: string) {
  return locale === "en" ? en : nl;
}

function httpUrl(value: string) {
  const trimmed = value.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  if (trimmed.startsWith("/") && typeof window !== "undefined") return `${window.location.origin}${trimmed}`;
  return "";
}

const ROLES: { id: StudioCharacterRole; nl: string; en: string }[] = [
  { id: "human", nl: "Persoon", en: "Person" },
  { id: "mascot", nl: "Mascotte", en: "Mascot" },
  { id: "other", nl: "Verzonnen figuur", en: "Fictional character" },
];

const TRAITS = ["Grappig", "Serieus", "Vriendelijk", "Zakelijk"];

function Portrait({ url, name }: { url: string; name: string }) {
  if (!url) return <span className="s2-thumb">{name.slice(0, 1)}</span>;
  const src = studioLibraryThumbUrl(url) ?? url;
  return <span className="s2-thumb" role="img" aria-label={name} style={{ height: 148, background: `center top / contain no-repeat url(${JSON.stringify(src)})` }} />;
}

export function CharacterOverview() {
  const [locale] = useLocale();
  const [rows, setRows] = useState<StudioCharacterListItem[] | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let gone = false;
    void fetchStudioCharacters().then((res) => {
      if (gone) return;
      setRows(res.ok ? res.data.characters : []);
    });
    return () => {
      gone = true;
    };
  }, []);

  const visible = (rows ?? []).filter((row) => row.name.toLowerCase().includes(query.trim().toLowerCase()) || row.description.toLowerCase().includes(query.trim().toLowerCase()));
  const groups = collectIdentityVariants(visible);

  return (
    <main>
      <div className="s2-lib-head">
        <h1 className="s2-lib-title">{label(locale, "Personages", "Characters")}</h1>
        <Link className="s2-quiet" href="/studio/app/beoordeling">{label(locale, "Vergelijk", "Compare")}</Link>
        <Link className="s2-primary" href="/studio/app/library/personages/new">{label(locale, "+ Nieuw personage", "+ New character")}</Link>
      </div>
      <label className="s2-field">
        {label(locale, "Zoek een personage", "Search for a character")}
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={label(locale, "Zoek een personage", "Search for a character")} />
      </label>
      {rows === null ? <p>{label(locale, "Personages laden…", "Loading characters…")}</p> : null}
      {rows && visible.length === 0 ? (
        <p className="s2-note">{label(locale, "Nog geen personage. Je kunt er een maken met een foto die je al hebt.", "No characters yet. You can make one from a photo you already have.")}</p>
      ) : null}
      {groups.map((group) => (
        <section key={group.identityId} className="s2-cats" aria-label={group.identityName}>
          <h2 className="s2-lib-title">{group.identityName}</h2>
          {group.variants.filter((variant) => variant.characterId && !variant.lookId).map((variant) => {
            const row = visible.find((item) => item.id === variant.characterId);
            if (!row) return null;
            return (
              <Link key={row.id} className="s2-cat" href={`/studio/app/library/personages/${row.id}`}>
                <Portrait url={row.referenceImageUrl} name={row.name} />
                <strong>{row.name}</strong>
                <span>{variant.style} · {row.description || row.defaultClothing || label(locale, "Mijn personage", "My character")}</span>
                <span>{row.voiceEnabled && row.voiceProfile ? label(locale, "Stem ingesteld", "Voice set") : label(locale, "Geen stem", "No voice")}</span>
              </Link>
            );
          })}
          {group.variants.filter((variant) => variant.lookId && variant.portraitUrl).map((variant) => (
            <Link key={variant.id} className="s2-cat" href={`/studio/app/library/personages/${variant.characterId}`}>
              <Portrait url={variant.portraitUrl} name={variant.name} />
              <strong>{variant.name}</strong>
              <span>{variant.style} · {variant.clothing || variant.hair || label(locale, "Opgeslagen uitvoering", "Saved execution")}</span>
              <span>{variant.approval === "approved" ? label(locale, "Goedgekeurd", "Approved") : label(locale, "Kandidaat", "Candidate")}</span>
            </Link>
          ))}
        </section>
      ))}
    </main>
  );
}

type Photo = { url: string; key: string; name: string };

export function CharacterCreator() {
  const [locale] = useLocale();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [role, setRole] = useState<StudioCharacterRole>("human");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [portrait, setPortrait] = useState<Photo | null>(null);
  const [extra, setExtra] = useState<Photo | null>(null);
  const [clothing, setClothing] = useState("");
  const [accessories, setAccessories] = useState("");
  const [traits, setTraits] = useState<string[]>([]);
  const [voiceId, setVoiceId] = useState("");
  const [written, setWritten] = useState("");
  const [spoken, setSpoken] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let gone = false;
    void fetch("/api/studio/library/assets?family=image&limit=40", { credentials: "same-origin" })
      .then((res) => res.json())
      .then((body: { assets?: Array<{ title?: string; previewUrl?: string; storageKey?: string; id: string }> }) => {
        if (gone) return;
        const next = (body.assets ?? [])
          .map((asset) => ({
            name: asset.title || "Foto",
            url: httpUrl(asset.previewUrl || ""),
            key: asset.storageKey || asset.id,
          }))
          .filter((asset) => asset.url);
        setPhotos(next);
      })
      .catch(() => {
        if (!gone) setPhotos([]);
      });
    return () => {
      gone = true;
    };
  }, []);

  async function upload(file: File, target: "portrait" | "extra") {
    setMessage("");
    const form = new FormData();
    form.set("file", file);
    try {
      const uploaded = await postWizardImageUpload(form);
      const photo = { name: file.name, url: uploaded.workingImageUrl, key: uploaded.workingStorageKey };
      if (target === "portrait") setPortrait(photo);
      else setExtra(photo);
    } catch {
      setMessage(label(locale, "De foto is niet opgeslagen. Kies een foto uit je bibliotheek.", "The photo was not saved. Choose a photo from your library."));
    }
  }

  const readiness = characterReadiness({
    referenceImageUrl: portrait?.url ?? "",
    voiceEnabled: Boolean(voiceId),
    voiceProfile: voiceId,
    mouthClosedAssetUrl: "",
    mouthSmallAssetUrl: "",
    mouthMediumAssetUrl: "",
    mouthWideAssetUrl: "",
  });

  async function save() {
    if (!portrait) return;
    setBusy(true);
    setMessage("");
    const voice = CHARACTER_VOICE_CHOICES.find((choice) => choice.id === voiceId);
    const res = await createStudioCharacterApi({
      name: name.trim(),
      role,
      description,
      personality: traits.join(", "),
      referenceImageUrl: portrait.url,
      referenceStorageKey: portrait.key,
      defaultClothing: clothing,
      defaultAccessories: accessories,
      appearanceMemory: "",
      referenceNotes: referenceNoteWithExtra("", extra?.url ?? ""),
      identityStrength: "strong",
      continuityStrength: "strong",
      voiceEnabled: Boolean(voiceId),
      voiceProvider: voiceId ? "elevenlabs" : "",
      voiceProfile: voiceId,
      voiceLanguage: "nl",
      voiceDescription: voice ? voice.nl : "",
      voiceNotes: written.trim() && spoken.trim() ? pronunciationNote(written, spoken) : "",
    });
    setBusy(false);
    if (!res.ok) {
      setMessage(label(locale, "Het personage is niet opgeslagen.", "The character was not saved."));
      return;
    }
    router.push(`/studio/app/library/personages/${res.data.character.id}`);
  }

  return (
    <main>
      <h1>{label(locale, "Nieuw personage", "New character")}</h1>
      {step === 0 ? (
        <section>
          <h2>{label(locale, "Wie is je personage?", "Who is your character?")}</h2>
          <label className="s2-field">{label(locale, "Naam", "Name")}<input value={name} onChange={(event) => setName(event.target.value)} /></label>
          <div className="s2-actions">
            {ROLES.map((item) => (
              <button key={item.id} type="button" className={role === item.id ? "s2-primary" : "s2-quiet"} onClick={() => setRole(item.id)}>{label(locale, item.nl, item.en)}</button>
            ))}
          </div>
          <label className="s2-field">{label(locale, "Korte omschrijving", "Short description")}<input value={description} onChange={(event) => setDescription(event.target.value)} /></label>
          <button type="button" className="s2-primary" disabled={!name.trim()} onClick={() => setStep(1)}>{label(locale, "Verder", "Continue")}</button>
        </section>
      ) : null}
      {step === 1 ? (
        <section>
          <h2>{label(locale, "Uiterlijk", "Appearance")}</h2>
          <p>{label(locale, "Verplicht: één hoofdportret. Extra foto's zijn optioneel.", "Required: one main portrait. Extra photos are optional.")}</p>
          <div className="s2-cats">
            {photos.map((photo) => (
              <button key={photo.key} type="button" className="s2-cat" onClick={() => setPortrait(photo)}>
                <Portrait url={photo.url} name={photo.name} />
                <span>{photo.name}</span>
              </button>
            ))}
          </div>
          <label className="s2-drop">
            <input type="file" accept="image/*" capture="environment" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file, "portrait"); }} />
            <span>{label(locale, "Foto maken of uploaden", "Take or upload a photo")}</span>
          </label>
          {portrait ? <p>{label(locale, "Hoofdportret", "Main portrait")}: {portrait.name}</p> : null}
          <label className="s2-drop">
            <input type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file, "extra"); }} />
            <span>{label(locale, "Optionele extra foto", "Optional extra photo")}</span>
          </label>
          {photos.length > 1 ? (
            <button type="button" className="s2-quiet" onClick={() => setExtra(photos.find((photo) => photo.key !== portrait?.key) ?? null)}>
              {label(locale, "Gebruik een tweede bibliotheekfoto", "Use a second library photo")}
            </button>
          ) : null}
          <label className="s2-field">{label(locale, "Kleding", "Clothing")}<input value={clothing} onChange={(event) => setClothing(event.target.value)} /></label>
          <label className="s2-field">{label(locale, "Accessoires", "Accessories")}<input value={accessories} onChange={(event) => setAccessories(event.target.value)} /></label>
          <div className="s2-actions">
            <button type="button" className="s2-quiet" onClick={() => setStep(0)}>{label(locale, "Terug", "Back")}</button>
            <button type="button" className="s2-primary" disabled={!portrait} onClick={() => setStep(2)}>{label(locale, "Verder", "Continue")}</button>
          </div>
        </section>
      ) : null}
      {step === 2 ? (
        <section>
          <h2>{label(locale, "Stem en karakter", "Voice and character")}</h2>
          <p>{label(locale, "Een stem is optioneel. Opslaan maakt geen opname.", "A voice is optional. Saving does not make a recording.")}</p>
          <div className="s2-actions">
            <button type="button" className={voiceId === "" ? "s2-primary" : "s2-quiet"} onClick={() => setVoiceId("")}>{label(locale, "Geen stem", "No voice")}</button>
            {CHARACTER_VOICE_CHOICES.map((choice) => (
              <button key={choice.id} type="button" className={voiceId === choice.id ? "s2-primary" : "s2-quiet"} onClick={() => setVoiceId(choice.id)}>{label(locale, choice.nl, choice.en)}</button>
            ))}
          </div>
          <div className="s2-actions">
            {TRAITS.map((trait) => (
              <button key={trait} type="button" className={traits.includes(trait) ? "s2-primary" : "s2-quiet"} onClick={() => setTraits((prev) => prev.includes(trait) ? prev.filter((item) => item !== trait) : [...prev, trait])}>{trait}</button>
            ))}
          </div>
          <label className="s2-field">{label(locale, "Geschreven tekst", "Written text")}<input value={written} onChange={(event) => setWritten(event.target.value)} /></label>
          <label className="s2-field">{label(locale, "Zo uit te spreken", "Spoken as")}<input value={spoken} onChange={(event) => setSpoken(event.target.value)} /></label>
          <div className="s2-actions">
            <button type="button" className="s2-quiet" onClick={() => setStep(1)}>{label(locale, "Terug", "Back")}</button>
            <button type="button" className="s2-primary" onClick={() => setStep(3)}>{label(locale, "Verder", "Continue")}</button>
          </div>
        </section>
      ) : null}
      {step === 3 ? (
        <section>
          <h2>{label(locale, "Voorbereiding", "Preparation")}</h2>
          <ul>{readiness.map((state) => <li key={state}>{state}</li>)}</ul>
          <p>{label(locale, "Opslaan kost geen HC en start geen generatie.", "Saving costs no HC and starts no generation.")}</p>
          <div className="s2-actions">
            <button type="button" className="s2-quiet" onClick={() => setStep(2)}>{label(locale, "Terug", "Back")}</button>
            <button type="button" className="s2-primary" disabled={busy || !portrait} onClick={() => void save()}>{label(locale, "Opslaan", "Save")}</button>
          </div>
        </section>
      ) : null}
      {message ? <p role="status">{message}</p> : null}
    </main>
  );
}

export function CharacterDetail({ id }: { id: string }) {
  const [locale] = useLocale();
  const [character, setCharacter] = useState<StudioCharacterDetail | null>(null);
  const [name, setName] = useState("");
  const [clothing, setClothing] = useState("");
  const [sceneLook, setSceneLook] = useState("");
  const [voiceId, setVoiceId] = useState("");
  const [written, setWritten] = useState("");
  const [spoken, setSpoken] = useState("");
  const [pitchSemitones, setPitchSemitones] = useState(0);
  const [melody, setMelody] = useState(0.4);
  const [comicTiming, setComicTiming] = useState(0.35);
  const [intensity, setIntensity] = useState(0.45);
  const [saved, setSaved] = useState("");
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState<StudioAccessProblem | null>(null);
  const [lookName, setLookName] = useState("");
  const [lookHair, setLookHair] = useState("");
  const [lookAccessories, setLookAccessories] = useState("");
  const [purpose, setPurpose] = useState<"face" | "body" | "outfit" | "hair" | "facial-hair" | "accessory" | "pose" | "location">("outfit");
  const [libraryPhotos, setLibraryPhotos] = useState<Photo[]>([]);

  useEffect(() => {
    let gone = false;
    void fetchStudioCharacter(id).then((res) => {
      if (gone) return;
      if (res.status === 401) {
        window.location.assign(studioLoginHref(`${window.location.pathname}${window.location.search}`));
        return;
      }
      if (!res.ok) {
        setProblem(studioAccessProblem(res.status));
        return;
      }
      const row = res.data.character;
      setCharacter(row);
      setName(row.name);
      setClothing(row.defaultClothing);
      setVoiceId(row.voiceEnabled ? row.voiceProfile : "");
      const pronunciation = readPronunciation(row.voiceNotes);
      setWritten(pronunciation?.written ?? "");
      setSpoken(pronunciation?.spoken ?? "");
      const style = row.voiceProfilesByLanguage?.nl?.speechStyle;
      setPitchSemitones(style?.pitchSemitones ?? 0);
      setMelody(style?.melody ?? 0.4);
      setComicTiming(style?.comicTiming ?? 0.35);
      setIntensity(style?.intensity ?? 0.45);
      setSaved(JSON.stringify({ name: row.name, clothing: row.defaultClothing, voice: row.voiceProfile, notes: row.voiceNotes }));
    }).catch(() => {
      if (!gone) setProblem("failed");
    });
    return () => {
      gone = true;
    };
  }, [id]);

  useEffect(() => {
    let gone = false;
    void fetch("/api/studio/library/assets?family=image&limit=12", { credentials: "same-origin" })
      .then((res) => res.json())
      .then((body: { assets?: Array<{ title?: string; previewUrl?: string; storageKey?: string; id: string }> }) => {
        if (gone) return;
        setLibraryPhotos((body.assets ?? []).map((asset) => ({
          name: asset.title || "Foto",
          url: httpUrl(asset.previewUrl || ""),
          key: asset.storageKey || asset.id,
        })).filter((asset) => asset.url));
      })
      .catch(() => {
        if (!gone) setLibraryPhotos([]);
      });
    return () => {
      gone = true;
    };
  }, [id]);

  if (!character) {
    if (!problem) return <main><p>{label(locale, "Personage laden…", "Loading character…")}</p></main>;
    return <StudioAccessNotice problem={problem} retryHref={`/studio/app/library/personages/${id}`} backHref="/studio/app/library/personages" />;
  }

  const extra = readExtraReference(character.referenceNotes);
  const readiness = characterReadiness(character);
  const looks = parseCharacterLooks(character.appearanceMemory).looks;
  const references = activeCharacterReferences(character.referenceNotes);
  const voice = CHARACTER_VOICE_CHOICES.find((choice) => choice.id === voiceId);

  function cancel() {
    if (!character || !saved) return;
    const previous = JSON.parse(saved) as { name: string; clothing: string; voice: string; notes: string };
    setName(previous.name);
    setClothing(previous.clothing);
    setVoiceId(character.voiceEnabled ? previous.voice : "");
    const pronunciation = readPronunciation(previous.notes);
    setWritten(pronunciation?.written ?? "");
    setSpoken(pronunciation?.spoken ?? "");
    setSceneLook("");
    setMessage(label(locale, "Wijzigingen geannuleerd.", "Edits cancelled."));
  }

  async function save(nextClothing = clothing) {
    const res = await updateStudioCharacterApi(id, {
      name: name.trim(),
      defaultClothing: nextClothing,
      voiceEnabled: Boolean(voiceId),
      voiceProvider: voiceId ? "elevenlabs" : "",
      voiceProfile: voiceId,
      voiceLanguage: "nl",
      voiceDescription: voice?.nl ?? "",
      voiceNotes: written.trim() && spoken.trim() ? pronunciationNote(written, spoken) : "",
      voiceProfilesByLanguage: {
        ...(character?.voiceProfilesByLanguage ?? {}),
        nl: {
          ...(character?.voiceProfilesByLanguage?.nl ?? {}),
          voiceEnabled: Boolean(voiceId),
          voiceProvider: voiceId ? "elevenlabs" : "",
          voiceProfile: voiceId,
          speechStyle: customerSpeechStyle({
            voiceId: voiceId || "unassigned",
            modelId: "eleven_multilingual_v2",
            pitchSemitones,
            melody,
            comicTiming,
            intensity,
            locked: false,
            ownerChoicePending: false,
          }),
        },
      },
    });
    if (!res.ok) {
      setMessage(label(locale, "Opslaan is niet gelukt.", "Saving did not work."));
      return;
    }
    setCharacter(res.data.character);
    setSaved(JSON.stringify({ name: res.data.character.name, clothing: res.data.character.defaultClothing, voice: res.data.character.voiceProfile, notes: res.data.character.voiceNotes }));
    setMessage(label(locale, "Opgeslagen. Dit kost geen HC.", "Saved. This costs no HC."));
  }

  async function saveLook(makeDefault: boolean) {
    if (!character) return;
    const nameValue = lookName.trim();
    if (!nameValue) return;
    const memory = upsertCharacterLook(character.appearanceMemory, {
      id: nameValue.toLowerCase().replace(/\s+/g, "-"),
      name: nameValue,
      clothing,
      hair: lookHair,
      accessories: lookAccessories,
      isDefault: makeDefault,
      status: makeDefault ? "approved" : "candidate",
    });
    const res = await updateStudioCharacterApi(id, {
      appearanceMemory: memory,
      ...(makeDefault ? { defaultClothing: clothing } : {}),
    });
    if (!res.ok) {
      setMessage(label(locale, "De variant is niet opgeslagen.", "The variant was not saved."));
      return;
    }
    setCharacter(res.data.character);
    if (makeDefault) setClothing(res.data.character.defaultClothing);
    setMessage(label(locale, "Variant opgeslagen. Dit kost geen HC.", "Variant saved. This costs no HC."));
  }

  async function updateLook(lookId: string, patch: { status?: "candidate" | "approved" | "archived"; isDefault?: boolean; name?: string }) {
    if (!character) return;
    const current = parseCharacterLooks(character.appearanceMemory);
    const looks = current.looks.map((look) => {
      if (look.id !== lookId) return patch.isDefault ? { ...look, isDefault: false } : look;
      if (patch.isDefault && look.status === "candidate") return look;
      return { ...look, ...patch };
    });
    const res = await updateStudioCharacterApi(id, {
      appearanceMemory: serializeCharacterLooks(current.text, looks),
    });
    if (!res.ok) {
      setMessage(label(locale, "De variant is niet bijgewerkt.", "The variant was not updated."));
      return;
    }
    setCharacter(res.data.character);
    setMessage(label(locale, "Variant bijgewerkt. Dit kost geen HC.", "Variant updated. This costs no HC."));
  }

  async function addReference(photo: Photo) {
    if (!character) return;
    const stored = purpose === "face"
      ? { role: "face" as const, label: "Gezicht" }
      : purpose === "body"
        ? { role: "body" as const, label: "Lichaamsbouw" }
        : purpose === "outfit"
          ? { role: "clothing" as const, label: "Kleding" }
          : purpose === "hair"
            ? { role: "hair" as const, label: "Kapsel" }
            : purpose === "facial-hair"
              ? { role: "facial-hair" as const, label: "Gezichtsbeharing" }
              : purpose === "pose"
                ? { role: "pose" as const, label: "Houding" }
                : purpose === "location"
                  ? { role: "location" as const, label: "Locatie" }
                  : { role: "accessories" as const, label: "Accessoire" };
    const notes = attachCharacterReference(character.referenceNotes, {
      role: stored.role,
      imageUrl: photo.url,
      storageKey: photo.key,
      label: stored.label,
    });
    const res = await updateStudioCharacterApi(id, { referenceNotes: notes });
    if (!res.ok) {
      setMessage(label(locale, "De foto is niet gekoppeld.", "The photo was not attached."));
      return;
    }
    setCharacter(res.data.character);
    setMessage(label(locale, "Foto gekoppeld. Dit vervangt het gezicht niet vanzelf.", "Photo attached. This does not replace the face by itself."));
  }

  function openPreset(preset: string) {
    window.location.assign(`/studio/creative?preset=${preset}&characterId=${encodeURIComponent(id)}`);
  }

  return (
    <main>
      <Portrait url={character.referenceImageUrl} name={character.name} />
      <label className="s2-field">{label(locale, "Naam", "Name")}<input value={name} onChange={(event) => setName(event.target.value)} /></label>
      <p>{character.description}</p>
      <ul>{readiness.map((state) => <li key={state}>{state}</li>)}</ul>
      {extra ? <p>{label(locale, "Extra foto", "Extra photo")}: {extra}</p> : null}
      <label className="s2-field">{label(locale, "Standaardkleding", "Default clothing")}<input value={clothing} onChange={(event) => setClothing(event.target.value)} /></label>
      <label className="s2-field">{label(locale, "Alleen voor deze video", "Only for this video")}<input value={sceneLook} onChange={(event) => setSceneLook(event.target.value)} /></label>
      <div className="s2-actions">
        <button type="button" className="s2-quiet" onClick={() => { sessionStorage.setItem(`hc-scene-look-${id}`, sceneLook); setMessage(label(locale, "Deze kleding blijft bij deze sessie.", "This clothing stays with this session.")); }}>{label(locale, "Alleen voor deze video", "Only for this video")}</button>
        <button type="button" className="s2-quiet" onClick={() => void save(clothing)}>{label(locale, "Als standaard instellen", "Set as default")}</button>
      </div>
      <h2>{label(locale, "Uitstraling", "Appearance")}</h2>
      <p className="s2-muted">{label(locale, "Een opgeslagen voorkeur. Geen gemeten gelijkenis.", "A stored preference. Not a measured likeness.")}</p>
      {looks.length === 0 ? <p>{label(locale, "Nog geen opgeslagen variant.", "No saved variant yet.")}</p> : null}
      <ul>
        {looks.map((look) => (
          <li key={look.id}>
            {look.imageUrl ? <a href={look.imageUrl} target="_blank" rel="noreferrer"><img src={look.imageUrl} alt={look.name} style={{ width: "100%", maxHeight: 320, objectFit: "contain", background: "#d9d3c7" }} /></a> : null}
            <span>{look.name}{look.isDefault ? " · standaard" : ""} · {look.clothing}</span>
            {look.status === "candidate" ? <span> · kandidaat, nog niet goedgekeurd</span> : null}
            {look.status === "archived" ? <span> · gearchiveerd</span> : null}
            <div className="s2-actions">
              <button type="button" className="s2-quiet" onClick={() => void updateLook(look.id, { status: "approved" })}>{label(locale, "Goedkeuren", "Approve")}</button>
              <button type="button" className="s2-quiet" onClick={() => void updateLook(look.id, { status: "archived", isDefault: false })}>{label(locale, "Archiveren", "Archive")}</button>
              <button type="button" className="s2-quiet" disabled={look.status === "candidate"} onClick={() => void updateLook(look.id, { isDefault: true, status: "approved" })}>{label(locale, "Als standaard instellen", "Set as default")}</button>
              <button type="button" className="s2-quiet" onClick={() => { if (lookName.trim()) void updateLook(look.id, { name: lookName.trim() }); }}>{label(locale, "Hernoemen", "Rename")}</button>
            </div>
          </li>
        ))}
      </ul>
      <label className="s2-field">{label(locale, "Nieuwe variant", "New variant")}<input value={lookName} onChange={(event) => setLookName(event.target.value)} /></label>
      <label className="s2-field">{label(locale, "Kapsel", "Hairstyle")}<input value={lookHair} onChange={(event) => setLookHair(event.target.value)} /></label>
      <label className="s2-field">{label(locale, "Accessoires", "Accessories")}<input value={lookAccessories} onChange={(event) => setLookAccessories(event.target.value)} /></label>
      <div className="s2-actions">
        <button type="button" className="s2-quiet" onClick={() => void saveLook(false)}>{label(locale, "Opslaan als variant", "Save as variant")}</button>
        <button type="button" className="s2-quiet" onClick={() => void saveLook(true)}>{label(locale, "Als standaard gebruiken", "Use as default")}</button>
      </div>
      <div className="s2-actions">
        {([
          ["face", "Gezicht"],
          ["body", "Lichaamsbouw"],
          ["outfit", "Kleding"],
          ["hair", "Kapsel"],
          ["facial-hair", "Gezichtsbeharing"],
          ["accessory", "Accessoire"],
          ["pose", "Houding"],
          ["location", "Locatie"],
        ] as const).map(([value, text]) => (
          <button key={value} type="button" className={purpose === value ? "s2-primary" : "s2-quiet"} onClick={() => setPurpose(value)}>{text}</button>
        ))}
      </div>
      <div className="s2-actions">
        {libraryPhotos.slice(0, 4).map((photo) => (
          <button key={photo.key} type="button" className="s2-quiet" onClick={() => void addReference(photo)}>{photo.name}</button>
        ))}
      </div>
      {references.length > 0 ? (
        <ul>
          {references.map((ref) => (
            <li key={ref.id}>{ref.label}</li>
          ))}
        </ul>
      ) : null}
      <h2>{label(locale, "Stem", "Voice")}</h2>
      <div className="s2-actions">
        <button type="button" className={voiceId === "" ? "s2-primary" : "s2-quiet"} onClick={() => setVoiceId("")}>{label(locale, "Geen stem", "No voice")}</button>
        {CHARACTER_VOICE_CHOICES.map((choice) => (
          <button key={choice.id} type="button" className={voiceId === choice.id ? "s2-primary" : "s2-quiet"} onClick={() => setVoiceId(choice.id)}>{label(locale, choice.nl, choice.en)}</button>
        ))}
      </div>
      <p className="s2-muted">{label(locale, "Er is geen opgeslagen stemfragment om af te spelen. Een keuze maakt geen nieuwe opname.", "There is no stored voice sample to play. A choice does not make a new recording.")}</p>
      <label className="s2-field">{label(locale, "Toonhoogte in halve tonen", "Pitch in semitones")}<input type="number" min={-3} max={3} step={1} value={pitchSemitones} onChange={(event) => setPitchSemitones(Number(event.target.value))} /></label>
      <label className="s2-field">{label(locale, "Spreekmelodie", "Speech melody")}<input type="range" min={0} max={1} step={0.05} value={melody} onChange={(event) => setMelody(Number(event.target.value))} /></label>
      <label className="s2-field">{label(locale, "Komische timing", "Comic timing")}<input type="range" min={0} max={1} step={0.05} value={comicTiming} onChange={(event) => setComicTiming(Number(event.target.value))} /></label>
      <label className="s2-field">{label(locale, "Intensiteit", "Intensity")}<input type="range" min={0} max={1} step={0.05} value={intensity} onChange={(event) => setIntensity(Number(event.target.value))} /></label>
      <p className="s2-muted">{label(locale, "De geschreven dialoog blijft de oorspronkelijke spelling houden. Opslaan start geen opname.", "The written dialogue keeps the original spelling. Saving does not start a recording.")}</p>
      <label className="s2-field">{label(locale, "Geschreven tekst", "Written text")}<input value={written} onChange={(event) => setWritten(event.target.value)} /></label>
      <label className="s2-field">{label(locale, "Zo uit te spreken", "Spoken as")}<input value={spoken} onChange={(event) => setSpoken(event.target.value)} /></label>
      <div className="s2-actions">
        <button type="button" className="s2-quiet" onClick={cancel}>{label(locale, "Annuleren", "Cancel")}</button>
        <button type="button" className="s2-primary" onClick={() => void save()}>{label(locale, "Opslaan", "Save")}</button>
        <button type="button" className="s2-primary" onClick={() => openPreset("red_carpet_moment")}>{label(locale, "Gebruik in Rode loper", "Use on the red carpet")}</button>
        <button type="button" className="s2-quiet" onClick={() => openPreset("score_goal")}>{label(locale, "Gebruik bij Zelf scoren", "Use for scoring")}</button>
      </div>
      {message ? <p role="status">{message}</p> : null}
    </main>
  );
}
