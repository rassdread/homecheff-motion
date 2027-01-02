"use client";

import { studioProductionDownloadName } from "@/lib/studio-production-download-name";
import { uploadStudioLibraryMedia } from "@/lib/studio-chat-upload";
import { STUDIO_LIBRARY_DIRECT_MP4_MAX_BYTES } from "@/lib/studio-library-upload-contract";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { studioEditorUrl, type EditorChange, type EditorQuote, type EditorView, type EditorWork } from "@/lib/studio-production-editor";
import type { LocalMontageJobStatus } from "@/lib/studio-local-montage-status";
import { LocalMontageProgress } from "../../../../local-montage-progress";
import styles from "./editor.module.css";

type Quote = EditorQuote & { mode: "timeline" | "captions" };
type Loaded = { project: EditorView; job: LocalMontageJobStatus | null };
type Category = "Beeld" | "Tekst" | "Geluid";

const seconds = (value: number) => `${Intl.NumberFormat("nl-NL", { maximumFractionDigits: 2 }).format(value)} s`;
const percentage = (value: number) => `${Math.round(value * 100)}%`;

export default function ProductionEditorPage() {
  const { id, version } = useParams<{ id: string; version: string }>();
  return <Editor key={`${id}:${version}`} id={id} version={version} />;
}

function Editor({ id, version }: { id: string; version: string }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const [failure, setFailure] = useState("");
  const [category, setCategory] = useState<Category>("Beeld");
  const [draft, setDraft] = useState<Partial<Record<string, EditorChange>>>({});
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [accepted, setAccepted] = useState<LocalMontageJobStatus | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ projectId: id, version });
    void fetch(`/api/studio/production-editor?${params}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(response.status === 401 ? "Log in om deze video te openen." : "Deze videoversie kon niet worden geopend.");
        const data = await response.json() as Loaded;
        if (!controller.signal.aborted) setLoaded(data);
      }).catch((error: unknown) => {
        if (!controller.signal.aborted) setFailure(error instanceof Error ? error.message : "De editor is niet bereikbaar.");
      });
    return () => controller.abort();
  }, [id, version]);

  function change(key: string, value: EditorChange | null) {
    setDraft((current) => ({ ...current, [key]: value ?? undefined }));
    setQuote(null);
    setMessage("");
  }
  const project = loaded?.project;
  const changes = Object.values(draft).filter((value): value is EditorChange => value != null);
  async function send(confirm: boolean) {
    if (!project?.activeVersion || !changes.length || busy || (confirm && !quote)) return;
    setBusy(true);
    setMessage("");
    const work: EditorWork = { sourceVersion: project.version, activeVersion: project.activeVersion, changes };
    try {
      const response = await fetch("/api/studio/production-editor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(20_000),
        body: JSON.stringify({ projectId: id, work, ...(confirm ? { confirmation: quote } : {}) }),
      });
      const result = await response.json() as { message?: string; quote?: Quote; job?: LocalMontageJobStatus; code?: string };
      if (!response.ok) {
        if (result.code === "QUOTE_CHANGED" || result.code === "STALE_REVIEW_VERSION") setQuote(null);
        setMessage(result.message ?? "De aanvraag kon niet worden verwerkt. Er is niets bevestigd.");
        return;
      }
      if (result.quote) setQuote(result.quote);
      if (result.job) {
        setAccepted(result.job);
        setQuote(null);
        setDraft({});
      }
    } catch {
      setMessage(confirm
        ? "Studio heeft geen ontvangstbevestiging. Bekijk de voortgang of bevestig hetzelfde voorstel opnieuw; er wordt geen dubbele taak gestart."
        : "De prijs kon niet worden opgehaald. Probeer het opnieuw.");
    } finally { setBusy(false); }
  }

  async function editCopy(source: EditorView) {
    if (busy) return;
    setBusy(true);
    setCopyStatus("Videokopie voorbereiden…");
    try {
      const openCopy = (assetId: string) => {
        const query = new URLSearchParams({ projectId: source.projectId, version: String(source.version) });
        window.location.assign(`/studio/app/library/media/${encodeURIComponent(assetId)}/edit?${query}`);
      };
      if (source.libraryAssetId) return openCopy(source.libraryAssetId);
      const response = await fetch(source.previewUrl, { cache: "no-store", signal: AbortSignal.timeout(90000) });
      if (response.status !== 200 || !response.headers.get("content-type")?.startsWith("video/")) throw new Error();
      if (Number(response.headers.get("content-length")) > STUDIO_LIBRARY_DIRECT_MP4_MAX_BYTES) {
        await response.body?.cancel();
        setCopyStatus("De video is groter dan de montagegrens van 64 MiB.");
        return;
      }
      const blob = await response.blob();
      if (!blob.size || blob.size > STUDIO_LIBRARY_DIRECT_MP4_MAX_BYTES) throw new Error();
      const file = new File([blob], studioProductionDownloadName({ title: source.title, version: source.version }), { type: "video/mp4" });
      const asset = await uploadStudioLibraryMedia(file, percent => setCopyStatus(`Videokopie opslaan… ${Math.round(percent)}%`));
      openCopy(asset.id);
    } catch {
      setCopyStatus("De videokopie kon niet worden geopend. Controleer je opslagruimte en probeer opnieuw.");
    } finally { setBusy(false); }
  }

  if (!project) return <main className="s2-home"><Link href="/studio/app#studio-feed">← Naar je video’s</Link>
    <p role={failure ? "alert" : "status"}>{failure || "Videoversie openen…"}</p></main>;
  const timeline = project.editable === "timeline";
  const captionEdit = project.editable !== "view";
  const blocked = busy || Boolean(accepted);
  const job = accepted ?? loaded?.job;
  const move = draft.move;
  const music = draft.music;
  const end = draft.end;
  const endText = draft.endText;
  const scale = draft.subtitleScale;
  return (
    <main className={`s2-home ${styles.editor}`}>
      <header className={styles.header}>
        <Link href="/studio/app#studio-feed" className="s2-quiet">← Naar je video’s</Link>
        <h1>{project.title}</h1>
        <p className="s2-muted">Versie {project.version}{project.activeVersion && project.activeVersion !== project.version ? " · eerdere versie" : ""}</p>
        {project.versions.length > 1 ? <details>
          <summary>Andere versies</summary>
          <div className="s2-actions">{project.versions.map((item) => item !== project.version && <Link key={item}
            className="s2-quiet" href={studioEditorUrl(id, item)}>Versie {item}</Link>)}</div>
        </details> : null}
      </header>
      <div className={styles.layout}>
        <section className={styles.preview} aria-label={`Videovoorbeeld van versie ${project.version}`}>
          <video controls playsInline preload="metadata" src={project.previewUrl} />
          <button type="button" className="s2-primary" disabled={busy || changes.length > 0}
            onClick={() => void editCopy(project)}>Kopie bewerken · 0 HC</button>
          <p>Inkorten, tekst plaatsen en muziek mixen in de bibliotheek. De oorspronkelijke versie blijft bewaard.</p>
          {copyStatus ? <p role="status">{copyStatus}</p> : null}
          <a className="s2-quiet" href={project.downloadUrl}>Download versie {project.version}</a>
        </section>
        <div className={styles.body}>
          {project.editable !== "timeline" ? <p className="s2-note">
            {captionEdit ? "Bij deze export kan Studio de afzonderlijk opgeslagen ondertitels aanpassen. De andere lagen zijn niet volledig bewaard."
              : "Van deze versie zijn niet genoeg losse bronlagen bewaard om veilig opnieuw te monteren. Je kunt de voltooide video als kopie bewerken."}
          </p> : null}
          <nav className={styles.categories} aria-label="Onderdelen van de productie">
            {(["Beeld", "Tekst", "Geluid"] as const).map((label) => <button key={label} type="button"
              className="s2-quiet" aria-pressed={category === label} onClick={() => setCategory(label)}>{label}</button>)}
          </nav>
          <section aria-label={category} className={styles.controls}>
            {category === "Beeld" ? <>
              <h2>Scènes en bronmateriaal</h2>
              {!project.scenes.length ? <p className="s2-muted">Deze versie bevat geen afzonderlijk opgeslagen scènes.</p> : null}
              {project.scenes.map((item, index) => {
                const scene = index + 1;
                const replaceKey = `replace:${scene}`;
                const trimKey = `trim:${scene}`;
                const replace = draft[replaceKey];
                const trim = draft[trimKey];
                return <details key={scene} className={styles.card}>
                  <summary><span>Scène {scene}</span><small>{seconds(item.seconds)}{item.characters.length ? ` · ${item.characters.join(", ")}` : ""}</small></summary>
                  {item.video ? <video className={styles.thumbnail} src={`${item.video}#t=0.1`} poster={item.image ?? undefined} preload="metadata"
                    aria-label={`Bronfragment van scène ${scene}`} controls muted playsInline /> : item.image ?
                    // This owner-authenticated image must be loaded by the browser with the Studio session.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className={styles.thumbnail} src={item.image} alt={`Bronbeeld van scène ${scene}`} loading="lazy" /> : null}
                  {item.transition ? <p className="s2-muted">Overgang: {item.transition === "cut" ? "directe overgang" : item.transition}.</p> : null}
                  {item.characters.length ? <p>Personages: {item.characters.join(", ")}. De gemonteerde varianten blijven behouden.</p> : null}
                  {item.variants.map(({ character, looks }) => <p key={character} className="s2-muted">{character} · opgeslagen varianten: {looks.join(", ")}</p>)}
                  {timeline && item.replace.length ? <label className="s2-field">Vervang beeld door
                    <select disabled={blocked} value={replace?.kind === "replace" ? replace.source : ""} onChange={(event) => {
                      const source = Number(event.currentTarget.value);
                      change(replaceKey, source ? { kind: "replace", scene, source } : null);
                    }}>
                      <option value="">Huidig beeld behouden</option>
                      {item.replace.map((source) => <option key={source} value={source}>Bestaand beeld uit scène {source}</option>)}
                    </select>
                  </label> : null}
                  {timeline && item.trim ? <label className="s2-field">Inkorting (nieuwe duur in seconden)
                    <input type="number" step="any" min={0.05} max={item.seconds} placeholder={String(item.seconds.toFixed(2))}
                      disabled={blocked} value={trim?.kind === "trim" ? trim.seconds : ""} onChange={(event) => {
                        const value = event.currentTarget.valueAsNumber;
                        change(trimKey, Number.isFinite(value) && value < item.seconds ? { kind: "trim", scene, seconds: value } : null);
                      }} />
                  </label> : null}
                  {timeline && project.scenes.length > 2 ? <label className="s2-field">Verplaats deze scène vóór
                    <select disabled={blocked} value={move?.kind === "move" && move.scene === scene ? move.before : ""} onChange={(event) => {
                      const before = Number(event.currentTarget.value);
                      change("move", before ? { kind: "move", scene, before } : null);
                    }}>
                      <option value="">Huidige volgorde behouden</option>
                      {project.scenes.map((_, i) => i + 1 !== scene && i + 1 !== scene + 1
                        ? <option value={i + 1} key={i}>Scène {i + 1}</option> : null)}
                    </select>
                  </label> : null}
                  {!item.replace.length ? <p className="s2-muted">Geen passend ander beeld in deze versie. Dialoog en effecten blijven behouden.</p> : null}
                </details>;
              })}
            </> : category === "Tekst" ? <>
              <h2>Tekst in beeld</h2>
              <details className={styles.card}>
                <summary><span>Ondertiteling</span><small>{project.captions.length ? `${project.captions.length} regels` : "Geen losse ondertitels"}</small></summary>
                {project.captions.map((cue, index) => {
                  const key = `caption:${index}`;
                  const edit = draft[key];
                  const baseline = cue.text.replace(/\s+/g, " ");
                  return <label className="s2-field" key={key}>
                    <span>Regel {index + 1} · {seconds(cue.start)} – {seconds(cue.end)}</span>
                    <input value={edit?.kind === "caption" ? edit.text : baseline} disabled={blocked || !captionEdit}
                      maxLength={Math.max(68, baseline.length)} onChange={(event) => {
                        const text = event.currentTarget.value;
                        change(key, text === baseline ? null : { kind: "caption", cue: index, text });
                      }} />
                  </label>;
                })}
                {captionEdit && project.subtitleScale != null ? <label className="s2-field">Grootte van de ondertiteling
                  <select disabled={blocked} value={scale?.kind === "subtitleScale" ? scale.scale : ""} onChange={(event) => {
                    const value = Number(event.currentTarget.value);
                    change("subtitleScale", value === 0.9 || value === 1 || value === 1.12 ? { kind: "subtitleScale", scale: value } : null);
                  }}>
                    <option value="">Huidige grootte behouden</option><option value="0.9">Klein</option>
                    <option value="1">Standaard</option><option value="1.12">Groot</option>
                  </select>
                </label> : null}
                <p className="s2-muted">Ondertiteling wijzigen past de gesproken opname niet aan.</p>
              </details>
              <details className={styles.card}>
                <summary><span>Eindkaart en call-to-action</span><small>{project.endCard?.seconds ? seconds(project.endCard.seconds) : "Opgeslagen export"}</small></summary>
                {project.endCard?.editable ? <>
                  <label className="s2-field">Tekst op de eindkaart
                    <input disabled={blocked} maxLength={52} placeholder="homecheff.eu" value={endText?.kind === "endText" ? endText.text : project.endCard.text ?? ""}
                      onChange={(event) => {
                        const text = event.currentTarget.value;
                        change("endText", text === (project.endCard?.text ?? "") ? null : { kind: "endText", text });
                      }} />
                  </label>
                  <label className="s2-field">Duur van de eindkaart
                    <select disabled={blocked} value={end?.kind === "end" ? end.seconds : ""} onChange={(event) => {
                      const value = Number(event.currentTarget.value);
                      change("end", value ? { kind: "end", seconds: value } : null);
                    }}>
                      <option value="">Huidige duur behouden</option>
                      {[2, 3, 4, 5, 6].map((value) => <option key={value} value={value}>{seconds(value)}</option>)}
                    </select>
                  </label>
                </> : <p>{project.endCard?.text || "Er is geen afzonderlijk bewerkbare eindkaart opgeslagen."}</p>}
                {project.followCta ? <p>Volgoproep: {project.followCta}</p> : null}
              </details>
              <details className={styles.card}><summary>Logo en branding</summary>
                <p>{project.branding ? `${project.branding}. Logo, positie, kleur en lettertype blijven behouden.`
                  : "De branding uit deze export is niet als afzonderlijke laag toegankelijk."}</p>
              </details>
            </> : <>
              <h2>Geluid in deze versie</h2>
              <details className={styles.card}>
                <summary><span>Achtergrondmuziek</span><small>{project.music ? project.music.title ?? "Bestaande muziek" : "Niet afzonderlijk opgeslagen"}</small></summary>
                {project.music?.volume != null ? <p>Opgeslagen niveau: {percentage(project.music.volume)}.</p> : null}
                {project.music?.editable ? <label className="s2-field">Pas de bestaande muziek aan
                  <select disabled={blocked} value={music?.kind === "music" ? music.change : ""} onChange={(event) => {
                    const value = event.currentTarget.value;
                    change("music", value === "zachter" || value === "harder" || value === "weg" ? { kind: "music", change: value } : null);
                  }}>
                    <option value="">Huidig niveau behouden</option><option value="zachter">Zachter</option>
                    <option value="harder">Harder</option><option value="weg">Verwijderen</option>
                  </select>
                </label> : <p className="s2-muted">Er is geen herbruikbare losse muzieklaag beschikbaar.</p>}
              </details>
              <details className={styles.card}>
                <summary><span>Dialogen en voice-over</span><small>{project.scenes.filter((item) => item.hasVoice || item.hasClipAudio).length} scènes met bronopname</small></summary>
                {project.scenes.map((item, i) => {
                  if (!item.hasVoice && !item.hasClipAudio && !item.speech) return null;
                  const key = `voice:${i + 1}`;
                  const voice = draft[key];
                  return <div key={i} className={styles.soundItem}>
                    <strong>Scène {i + 1} · {item.speaker ?? (item.hasVoice ? "Bestaande stemopname" : "Geluid in bronfragment")}</strong>
                    <p>{item.speech ?? "De gesproken tekst is niet afzonderlijk opgeslagen."}</p>
                    {item.voice.length ? <label className="s2-field">Hergebruik opname uit
                      <select disabled={blocked} value={voice?.kind === "voice" ? voice.source : ""} onChange={(event) => {
                        const source = Number(event.currentTarget.value);
                        change(key, source ? { kind: "voice", scene: i + 1, source } : null);
                      }}><option value="">Huidige opname behouden</option>
                        {item.voice.map((source) => <option key={source} value={source}>Scène {source}</option>)}
                      </select>
                    </label> : null}
                  </div>;
                })}
              </details>
              <details className={styles.card}>
                <summary><span>Geluidseffecten</span><small>{project.scenes.reduce((n, item) => n + item.effects.length, 0)} losse effecten</small></summary>
                {project.scenes.map((item, i) => item.effects.length ? <div key={i} className={styles.soundItem}>
                  <strong>Scène {i + 1}</strong>
                  {item.effects.map((effect, index) => <p key={index}>{effect.label} · start {seconds(effect.offsetSeconds)} · duur {seconds(effect.durationSeconds)} · {percentage(effect.volume)}</p>)}
                  {item.hadEffects ? <label><input disabled={blocked} type="checkbox" checked={Boolean(draft[`sfx:${i + 1}`])}
                    onChange={(event) => change(`sfx:${i + 1}`, event.currentTarget.checked ? { kind: "sfx", scene: i + 1 } : null)} /> Effecten in deze scène verwijderen</label> : null}
                </div> : null)}
              </details>
            </>}
          </section>
          {job ? <LocalMontageProgress key={job.id} projectId={id} initial={job} en={false} showEditorLink /> : null}
          <footer className={styles.quote}>
            <div>
              <strong>Kosten</strong>
              <p>{accepted ? "Revisie aangevraagd · 0 HC" : quote ? `${quote.hc} HC` : changes.length ? "Nog geen offerte" : "Nog geen wijzigingen"}</p>
              {quote ? <ul>{quote.summary.map((item, i) => <li key={i}>{item}</li>)}</ul> : null}
              {quote?.hc === 0 ? <p className="s2-muted">Bestaande bronnen worden hergebruikt. Studio maakt een nieuwe versie en bewaart de eerdere versies.</p> : null}
              {quote && quote.hc > 0 ? <p>Deze handeling is niet kosteloos. Bespreek de benodigde generatie en de prijs eerst met de AI Director.</p> : null}
              {!accepted && !quote ? <p className="s2-muted">Je wijzigingen blijven een concept tot je bevestigt.</p> : null}
              {message ? <p role="status">{message}</p> : null}
            </div>
            <div className="s2-actions">
              {!accepted && changes.length > 0 && !quote ? <button className="s2-primary" type="button" disabled={busy}
                onClick={() => void send(false)}>Bereken kosten</button> : null}
              {!accepted && quote?.hc === 0 ? <button className="s2-primary" type="button" disabled={busy}
                onClick={() => void send(true)}>Opnieuw renderen · 0 HC</button> : null}
              <Link className="s2-quiet" href={`/studio/app?edit=${encodeURIComponent(id)}`}>Andere wijziging bespreken in AI Director</Link>
            </div>
          </footer>
        </div>
      </div>
    </main>
  );
}
