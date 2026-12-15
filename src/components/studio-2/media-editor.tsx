"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { loadLibraryCatalog } from "@/lib/studio-2-library-client";
import { applyEditCommand, applyOwnLines } from "@/lib/studio-2-direction";
import {
  emptyMediaEdit,
  layerVisibleAt,
  parseMediaEdit,
  type StudioEditExport,
  type StudioEditLayer,
  type StudioMediaEdit,
} from "@/lib/studio-2-media-edit";

type Recipe = {
  title: string;
  mimeType: string;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  edit: StudioMediaEdit;
  exportStatus: string;
  exportMessage: string;
  exports: StudioEditExport[];
  originalUrl: string;
};

type Panel = "trim" | "text" | "subtitle" | "audio" | "crop" | "logo";

function layerId() {
  return `laag-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function MediaEditor({ assetId }: { assetId: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [edit, setEdit] = useState<StudioMediaEdit>(emptyMediaEdit());
  const [panel, setPanel] = useState<Panel>(() => {
    if (typeof window === "undefined") return "trim";
    const focus = new URLSearchParams(window.location.search).get("focus");
    if (focus === "music") return "audio";
    if (focus === "text" || focus === "subtitle" || focus === "trim" || focus === "logo") return focus;
    return "trim";
  });
  const [time, setTime] = useState(0);
  const [saveState, setSaveState] = useState("Klaar");
  const [plain, setPlain] = useState(false);
  const [audioChoices, setAudioChoices] = useState<Array<{ id: string; name: string }>>([]);
  const [imageChoices, setImageChoices] = useState<Array<{ id: string; name: string }>>([]);
  const [ownLines, setOwnLines] = useState("Ontdek HomeCheff\nRechtstreeks uit jouw buurt\nZelfgemaakt met liefde\nMeld je vandaag nog aan");
  const [command, setCommand] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [crop, setCrop] = useState({ left: 0, top: 0, width: 160, height: 160 });
  const [cropUrl, setCropUrl] = useState("");
  const [notice, setNotice] = useState("");
  const exportKey = useRef("");

  useEffect(() => {
    let gone = false;
    void fetch(`/api/studio/library/media/${assetId}?edit=1`, { cache: "no-store" }).then(async (response) => {
      if (!response.ok || gone) return;
      const body = (await response.json()) as Recipe;
      if (gone) return;
      setRecipe(body);
      setEdit(parseMediaEdit(body.edit));
      if (body.mimeType.startsWith("image/")) setPanel("crop");
      if (body.width && body.height) {
        setCrop({ left: 0, top: 0, width: Math.min(body.width, body.height), height: Math.round(body.height * 0.66) });
      }
    });
    void loadLibraryCatalog().then((catalog) => {
      if (gone || !catalog) return;
      setAudioChoices(catalog.items.filter((item) => item.kind === "audio").map((item) => ({ id: item.id, name: item.name })));
      setImageChoices(catalog.items.filter((item) => item.kind === "image").map((item) => ({ id: item.id, name: item.name })));
    });
    return () => {
      gone = true;
    };
  }, [assetId]);

  useEffect(() => {
    if (!recipe) return;
    const handle = window.setTimeout(() => {
      setSaveState("Opslaan…");
      void fetch(`/api/studio/library/media/${assetId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ edit }),
      }).then((response) => setSaveState(response.ok ? "Opgeslagen" : "Niet opgeslagen"));
    }, 700);
    return () => window.clearTimeout(handle);
  }, [assetId, edit, recipe]);

  useEffect(() => {
    if (recipe?.exportStatus !== "rendering") return;
    const handle = window.setInterval(() => {
      void fetch(`/api/studio/library/media/${assetId}?edit=1`, { cache: "no-store" }).then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as Recipe;
        setRecipe(body);
        if (body.exportStatus === "ready") setNotice("De bewerkte video staat klaar.");
        if (body.exportStatus === "failed") setNotice(body.exportMessage || "De export is niet gelukt.");
      });
    }, 1500);
    return () => window.clearInterval(handle);
  }, [assetId, recipe?.exportStatus]);

  const duration = recipe?.durationSeconds ?? 0;
  const visible = useMemo(
    () => (plain ? [] : edit.layers.filter((layer) => layerVisibleAt(layer, time))),
    [edit.layers, plain, time]
  );

  function updateLayer(id: string, patch: Partial<StudioEditLayer>) {
    setEdit((current) => ({
      ...current,
      layers: current.layers.map((layer) => (layer.id === id ? { ...layer, ...patch } : layer)),
    }));
  }

  function addLayer(kind: "text" | "subtitle") {
    const start = Number(videoRef.current?.currentTime.toFixed(1) ?? 0);
    const layer: StudioEditLayer = {
      id: layerId(),
      kind,
      text: kind === "subtitle" ? "Ondertitel" : "Tekst",
      x: 0.5,
      y: kind === "subtitle" ? 0.82 : 0.22,
      start,
      end: Math.min(duration || start + 3, start + 3),
      size: kind === "subtitle" ? 3 : 4,
    };
    setEdit((current) => ({ ...current, layers: [...current.layers, layer].slice(0, 8) }));
    setSelected(layer.id);
    setPanel(kind === "subtitle" ? "subtitle" : "text");
  }

  async function exportVideo(clean: boolean) {
    if (!exportKey.current || recipe?.exportStatus !== "rendering") {
      exportKey.current = `edit-${Date.now().toString(36)}${clean ? "c" : "v"}`;
    }
    setNotice(clean ? "Schone export loopt op de server." : "Export loopt op de server. Je kunt dit scherm sluiten.");
    await fetch(`/api/studio/library/media/${assetId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ edit }),
    });
    const response = await fetch(`/api/studio/library/media/${assetId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "export", exportKey: exportKey.current, clean }),
    });
    const body = (await response.json().catch(() => null)) as { status?: string; messageNl?: string } | null;
    if (!response.ok) setNotice(body?.messageNl || "De export is niet gestart.");
    else setRecipe((current) => (current ? { ...current, exportStatus: body?.status || "rendering" } : current));
  }

  async function saveCrop() {
    setNotice("Uitsnede opslaan…");
    const response = await fetch(`/api/studio/library/media/${assetId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "crop", ...crop }),
    });
    const body = (await response.json().catch(() => null)) as { asset?: { previewUrl?: string }; messageNl?: string } | null;
    if (!response.ok || !body?.asset?.previewUrl) {
      setNotice(body?.messageNl || "De uitsnede is niet opgeslagen.");
      return;
    }
    setCropUrl(body.asset.previewUrl);
    setNotice("De uitsnede is een nieuw bestand. De originele foto blijft staan.");
  }

  if (!recipe) return <p>Editor laden…</p>;
  const image = recipe.mimeType.startsWith("image/");
  const latest = recipe.exports[recipe.exports.length - 1];

  return (
    <main className="s2-editor">
      <div className="s2-lib-head">
        <Link href="/studio/app/library/media">Terug</Link>
        <strong>{recipe.title}</strong>
        <span data-testid="editor-save-state">{saveState}</span>
      </div>
      <div className="s2-media-stage" ref={stageRef}>
        {image ? (
          <div role="img" aria-label={recipe.title} style={{ height: "52dvh", background: `center / contain no-repeat url(${recipe.originalUrl})` }} />
        ) : (
          <video
            ref={videoRef}
            src={recipe.originalUrl}
            controls
            playsInline
            onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
          />
        )}
        {visible.map((layer) => (
          <button
            key={layer.id}
            type="button"
            className={`s2-layer${selected === layer.id ? " is-on" : ""}`}
            style={{ left: `${layer.x * 100}%`, top: `${layer.y * 100}%`, fontSize: `${14 + layer.size * 2}px` }}
            onPointerDown={() => {
              const bounds = stageRef.current?.getBoundingClientRect();
              if (!bounds) return;
              setSelected(layer.id);
              const move = (next: PointerEvent) => {
                updateLayer(layer.id, {
                  x: Math.min(1, Math.max(0, (next.clientX - bounds.left) / bounds.width)),
                  y: Math.min(1, Math.max(0, (next.clientY - bounds.top) / bounds.height)),
                });
              };
              const up = () => {
                window.removeEventListener("pointermove", move);
                window.removeEventListener("pointerup", up);
              };
              window.addEventListener("pointermove", move);
              window.addEventListener("pointerup", up);
            }}
          >
            {layer.text}
          </button>
        ))}
      </div>
      {!image ? (
        <p className="s2-muted" data-testid="editor-clock">
          {time.toFixed(1)}s / {duration.toFixed(1)}s
        </p>
      ) : null}
      <div className="s2-actions" role="tablist">
        {image ? <button type="button" className="s2-quiet" onClick={() => setPanel("crop")}>Uitsnede</button> : null}
        {!image ? (
          <>
            <button type="button" className="s2-quiet" onClick={() => setPanel("trim")}>Bewerken</button>
            <button type="button" className="s2-quiet" onClick={() => setPanel("text")}>Tekst</button>
            <button type="button" className="s2-quiet" onClick={() => setPanel("subtitle")}>Ondertiteling</button>
            <button type="button" className="s2-quiet" onClick={() => setPanel("audio")}>Audio</button>
            <button type="button" className="s2-quiet" onClick={() => setPanel("logo")}>Elementen</button>
          </>
        ) : null}
      </div>
      {panel === "trim" && !image ? (
        <div className="s2-stack">
          <label className="s2-field">Start
            <input type="range" min={0} max={duration || 1} step={0.1} value={edit.trimStart} onChange={(event) => setEdit({ ...edit, trimStart: Number(event.target.value) })} />
          </label>
          <label className="s2-field">Einde
            <input type="range" min={0} max={duration || 1} step={0.1} value={edit.trimEnd ?? duration} onChange={(event) => setEdit({ ...edit, trimEnd: Number(event.target.value) })} />
          </label>
          <p className="s2-muted">{edit.trimStart.toFixed(1)}s tot {(edit.trimEnd ?? duration).toFixed(1)}s</p>
        </div>
      ) : null}
      {panel === "text" || panel === "subtitle" || panel === "logo" ? (
        <div className="s2-stack">
          {panel === "text" ? (
            <div className="s2-stack">
              <label className="s2-field">Mijn teksten
                <textarea value={ownLines} onChange={(event) => setOwnLines(event.target.value)} />
              </label>
              <div className="s2-actions">
                <button type="button" className="s2-primary" data-testid="editor-auto-place" onClick={() => setEdit((current) => applyOwnLines({ edit: current, lines: ownLines.split("\n"), duration, blocked: current.subjects }))}>Automatisch plaatsen</button>
                <button type="button" className="s2-quiet" onClick={() => setEdit((current) => ({ ...current, placement: "manual" }))}>Zelf aanpassen</button>
              </div>
              <label className="s2-field">Tekst in beeld
                <select value={edit.overlayLanguage} onChange={(event) => setEdit({ ...edit, overlayLanguage: event.target.value })}>
                  <option value="nl">Nederlands</option>
                  <option value="en">Engels</option>
                  <option value="fr">Frans</option>
                </select>
              </label>
              <label className="s2-field">Opdracht
                <input value={command} onChange={(event) => setCommand(event.target.value)} />
              </label>
              <button type="button" className="s2-quiet" onClick={() => setEdit((current) => applyEditCommand(current, command, duration))}>Opdracht toepassen</button>
            </div>
          ) : null}
          {panel !== "logo" ? (
            <button type="button" className="s2-primary" data-testid={panel === "subtitle" ? "editor-add-subtitle" : "editor-add-text"} onClick={() => addLayer(panel === "subtitle" ? "subtitle" : "text")}>
              {panel === "subtitle" ? "Ondertitel toevoegen" : "Tekst toevoegen"}
            </button>
          ) : (
            <label className="s2-field">Logo
              <select value={edit.logo?.assetId ?? ""} onChange={(event) => setEdit({ ...edit, logo: event.target.value ? { assetId: event.target.value, x: 0.82, y: 0.16, start: 0, end: duration || 1, scale: 0.18 } : null })}>
                <option value="">Geen</option>
                {imageChoices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
          )}
          {edit.layers.filter((layer) => (panel === "subtitle" ? layer.kind === "subtitle" : layer.kind === "text")).map((layer) => (
            <div key={layer.id} className="s2-stack">
              <input value={layer.text} aria-label="Tekst" onChange={(event) => updateLayer(layer.id, { text: event.target.value })} />
              <label className="s2-field">Van
                <input type="number" step={0.1} value={layer.start} onChange={(event) => updateLayer(layer.id, { start: Number(event.target.value) })} />
              </label>
              <label className="s2-field">Tot
                <input type="number" step={0.1} value={layer.end} onChange={(event) => updateLayer(layer.id, { end: Number(event.target.value) })} />
              </label>
              <button type="button" className="s2-quiet" onClick={() => setEdit({ ...edit, layers: edit.layers.filter((item) => item.id !== layer.id) })}>Verwijder</button>
            </div>
          ))}
        </div>
      ) : null}
      {panel === "audio" ? (
        <div className="s2-stack">
          <label className="s2-field">Origineel geluid
            <input type="range" min={0} max={1} step={0.05} value={edit.originalVolume} onChange={(event) => setEdit({ ...edit, originalVolume: Number(event.target.value) })} />
          </label>
          <label className="s2-field">Voice-over
            <select value={edit.voiceAssetId ?? ""} onChange={(event) => setEdit({ ...edit, voiceAssetId: event.target.value || null })}>
              <option value="">Geen</option>
              {audioChoices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="s2-field">Voice volume
            <input type="range" min={0} max={1} step={0.05} value={edit.voiceVolume} onChange={(event) => setEdit({ ...edit, voiceVolume: Number(event.target.value) })} />
          </label>
          <label className="s2-field">Muziek
            <select value={edit.musicAssetId ?? ""} onChange={(event) => setEdit({ ...edit, musicAssetId: event.target.value || null })}>
              <option value="">Geen</option>
              {audioChoices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="s2-field">Muziekvolume
            <input type="range" min={0} max={1} step={0.05} value={edit.musicVolume} onChange={(event) => setEdit({ ...edit, musicVolume: Number(event.target.value) })} />
          </label>
          <label className="s2-field">Muziek zachter tijdens de voice-over
            <input type="checkbox" checked={edit.duckMusic} onChange={(event) => setEdit({ ...edit, duckMusic: event.target.checked, speech: edit.speech.length > 0 ? edit.speech : [{ start: edit.voiceStart, end: edit.voiceStart + 3 }] })} />
          </label>
          <label className="s2-field">Gesproken taal
            <select value={edit.voiceLanguage} onChange={(event) => setEdit({ ...edit, voiceLanguage: event.target.value })}>
              <option value="original">Origineel geluid</option>
              <option value="nl">Nederlands</option>
              <option value="en">Engels</option>
            </select>
          </label>
          <label className="s2-field">Stem
            <select value={edit.voiceChoice} onChange={(event) => setEdit({ ...edit, voiceChoice: event.target.value })}>
              <option value="original">Origineel geluid</option>
              <option value="recording">Mijn opnames</option>
              <option value="library">Stem kiezen</option>
              <option value="character">Mijn personages</option>
              <option value="none">Geen voice-over</option>
            </select>
          </label>
        </div>
      ) : null}
      {panel === "crop" && image ? (
        <div className="s2-stack">
          <label className="s2-field">Links
            <input type="number" value={crop.left} onChange={(event) => setCrop({ ...crop, left: Number(event.target.value) })} />
          </label>
          <label className="s2-field">Boven
            <input type="number" value={crop.top} onChange={(event) => setCrop({ ...crop, top: Number(event.target.value) })} />
          </label>
          <label className="s2-field">Breedte
            <input type="number" value={crop.width} onChange={(event) => setCrop({ ...crop, width: Number(event.target.value) })} />
          </label>
          <label className="s2-field">Hoogte
            <input type="number" value={crop.height} onChange={(event) => setCrop({ ...crop, height: Number(event.target.value) })} />
          </label>
          <button type="button" className="s2-primary" onClick={() => void saveCrop()}>Bewaar uitsnede</button>
          {cropUrl ? <div role="img" aria-label="Uitsnede" className="s2-preview" style={{ height: 180, background: `center / contain no-repeat url(${cropUrl})` }} /> : null}
        </div>
      ) : null}
      <div className="s2-actions">
        {!image ? <button type="button" className="s2-primary" data-testid="editor-export" disabled={recipe.exportStatus === "rendering"} onClick={() => void exportVideo(false)}>Exporteren</button> : null}
        {!image ? <button type="button" className="s2-quiet" data-testid="editor-clean" disabled={recipe.exportStatus === "rendering"} onClick={() => void exportVideo(true)}>Zonder tekst</button> : null}
        <button type="button" className="s2-quiet" onClick={() => { setPlain((value) => !value); }}>
          {plain ? "Bewerking tonen" : "Origineel"}
        </button>
        <button type="button" className="s2-quiet" onClick={() => setEdit(emptyMediaEdit())}>Herstel bewerking</button>
      </div>
      {notice ? <p data-testid="editor-notice">{notice}</p> : null}
      {recipe.exportStatus === "rendering" ? <p data-testid="editor-rendering">Bezig met exporteren. Dit gaat door als je de pagina sluit.</p> : null}
      {latest ? (
        <section>
          <h2>Laatste export</h2>
          <video src={`/api/studio/library/media/${latest.id}`} controls playsInline data-testid="editor-export-player" />
          <p><a href={`/api/studio/library/media/${latest.id}?download=1`}>Download</a></p>
        </section>
      ) : null}
      {recipe.exports.length > 0 ? (
        <section>
          <h2>Versies</h2>
          <div className="s2-actions">
            {recipe.exports.map((item) => (
              <a key={`${item.key}-${item.id}`} className="s2-quiet" href={`/studio/app/library/media/${item.id}/edit`}>{item.title}</a>
            ))}
            <a className="s2-quiet" href={recipe.originalUrl}>Originele video</a>
          </div>
        </section>
      ) : null}
    </main>
  );
}
