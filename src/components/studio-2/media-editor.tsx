"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_SERIES_FOLLOW_CTA, SERIES_FOLLOW_CTA_SECONDS } from "@/lib/studio-series-follow-cta";
import { useLocale } from "@/i18n/client";
import { loadLibraryCatalog } from "@/lib/studio-2-library-client";
import { StudioAccessNotice } from "@/components/studio-2/studio-access-notice";
import { applyEditCommand, montageInstruction, applyOwnLines, duckedMusicVolume, protectArea, safeMargin } from "@/lib/studio-2-direction";
import { studioAccessProblem, studioLibraryMediaEditorHref, studioLoginHref, type StudioAccessProblem } from "@/lib/studio-2-access";
import { customerLibraryMediaUrl } from "@/lib/studio-media-classification";
import { containedAnchor, CUSTOMER_TEXT_LOOKS, customerTextLook, fontPixels, frameForFormat, measureCustomerText } from "@/lib/studio-2-text-measure";
import {
  emptyMediaEdit,
  layerVisibleAt, layerColor, timedLayers, closingArtwork, hasCaption,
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
  shots?: Array<{ start: number; end: number }>;
  shotSource?: string;
};

type Panel = "trim" | "text" | "subtitle" | "audio" | "crop" | "logo";

function timingNote(basis: string, source: string): string {
  const timing = basis === "shot_boundary"
    ? "De teksten volgen de beeldwisselingen."
    : basis === "customer_instruction"
      ? "De timing volgt je opdracht."
      : basis === "unavailable_semantic"
        ? "Dat moment is niet herkend. De tekst is op duur verdeeld."
        : basis === "duration_and_reading_time"
          ? "De teksten zijn verdeeld op duur en leestijd."
          : "";
  const seen = source === "detected" ? "Herkende voorwerpen blijven vrij." : "";
  return [timing, seen].filter(Boolean).join(" ");
}

function layerId() {
  return `laag-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function MediaEditor({ assetId }: { assetId: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const narration = useRef<HTMLAudioElement>(null);
  const soundtrack = useRef<HTMLAudioElement>(null);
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
  const [videoMetadata, setVideoMetadata] = useState<{ duration: number; width: number; height: number } | null>(null);
  const [saveState, setSaveState] = useState("Klaar");
  const [plain, setPlain] = useState(false);
  const [catalogTracks,setCatalogTracks] = useState<Array<{id:string;title:string}>>([]);
  const [audioChoices, setAudioChoices] = useState<Array<{ id: string; name: string; seconds?: number | null }>>([]);
  const [imageChoices, setImageChoices] = useState<Array<{ id: string; name: string }>>([]);
  const [ownLines, setOwnLines] = useState("");
  const [linesDirty, setLinesDirty] = useState(false);
  const [speakers,setSpeakers] = useState<string[]>([]);
  const [speaker,setSpeaker] = useState("");
  const [script,setScript] = useState("");
  const [language,setLanguage] = useState("nl");
  const [voiceBusy,setVoiceBusy] = useState(false);
  const [voiceMessage,setVoiceMessage] = useState("");
  const [quote,setQuote] = useState<{hc:number;token:string;expires:number;key:string}|null>(null);
  const [voiceLength,setVoiceLength] = useState<{id:string;seconds:number}|null>(null);
  const [command, setCommand] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [crop, setCrop] = useState({ left: 0, top: 0, width: 160, height: 160 });
  const [cropUrl, setCropUrl] = useState("");
  const [notice, setNotice] = useState("");
  const [locale] = useLocale();
  const english = locale === "en";
  const [showSafe, setShowSafe] = useState(false);
  const [reading, setReading] = useState(false);
  const [access, setAccess] = useState<StudioAccessProblem | "loading" | "ready">("loading");
  const exportKey = useRef("");
  const savedEdit = useRef<string | null>(null);
  const mediaUrl = customerLibraryMediaUrl(assetId);

  useEffect(() => {
    let gone = false;
    const params = new URLSearchParams(window.location.search);
    const query = new URLSearchParams({edit:"1",projectId:params.get("projectId") ?? "",version:params.get("version") ?? ""});
    void fetch(`${mediaUrl}?${query}`, { cache: "no-store" }).then(async (response) => {
      if (gone) return;
      if (response.status === 401) {
        window.location.assign(studioLoginHref(`${window.location.pathname}${window.location.search}`));
        return;
      }
      if (!response.ok) {
        setAccess(studioAccessProblem(response.status));
        return;
      }
      const body = (await response.json()) as Recipe;
      if (gone) return;
      setRecipe(body);
      if (body.mimeType.startsWith("video/")) {
        const key=params.get("director");
        if (key) {
          const draft=JSON.parse(sessionStorage.getItem("studio-edit-"+key) || "null");
          if (draft && draft.id===params.get("projectId") && draft.version===Number(params.get("version")) && typeof draft.text==="string") {
            setCommand(draft.text);
            setPanel("text");
            setNotice("AI Director · Controleer je opdracht en kies Opdracht toepassen.");
            sessionStorage.removeItem("studio-edit-"+key);
          }
        }
        void fetch(mediaUrl,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"voice-options"})})
          .then(r=>r.ok?r.json():null).then(data=>{if(!gone && data?.speakers) setSpeakers(data.speakers);}).catch(()=>undefined);
      }
      const loadedEdit = parseMediaEdit(body.edit);
      if (!loadedEdit.layers.length && english) loadedEdit.overlayLanguage = "en";
      savedEdit.current = JSON.stringify(loadedEdit);
      setEdit(loadedEdit);
      setAccess("ready");
      if (body.mimeType.startsWith("image/")) setPanel("crop");
      if (body.width && body.height) {
        setCrop({ left: 0, top: 0, width: Math.min(body.width, body.height), height: Math.round(body.height * 0.66) });
      }
    }).catch(() => {
      if (!gone) setAccess("failed");
    });
    void fetch("/api/studio/free-music/catalog",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(data=>{
      if (!gone && data?.enabled && Array.isArray(data.tracks)) setCatalogTracks(data.tracks.filter((track:{licenseDisplay:string;attributionRequired:boolean})=>track.licenseDisplay==="CC0 1.0" && !track.attributionRequired));
    }).catch(()=>undefined);
    void loadLibraryCatalog().then((catalog) => {
      if (gone || !catalog) return;
      setAudioChoices(catalog.items.filter((item) => item.kind === "audio").map((item) => ({ id: item.id, name: item.name, seconds:item.durationSeconds })));
      setImageChoices(catalog.items.filter((item) => item.kind === "image").map((item) => ({ id: item.id, name: item.name })));
    }).catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [mediaUrl, english]);

  useEffect(() => {
    if (access !== "ready") return;
    const snapshot = JSON.stringify(edit);
    if (savedEdit.current === snapshot) return;
    const handle = window.setTimeout(() => {
      setSaveState("Opslaan…");
      void fetch(mediaUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ edit }),
      }).then((response) => {
        if (response.ok) savedEdit.current = snapshot;
        setSaveState(response.ok ? "Opgeslagen" : "Niet opgeslagen");
      }).catch(() => setSaveState("Niet opgeslagen"));
    }, 700);
    return () => window.clearTimeout(handle);
  }, [access, edit, mediaUrl]);

  useEffect(() => {
    if (recipe?.exportStatus !== "rendering") return;
    const handle = window.setInterval(() => {
      void fetch(`${mediaUrl}?edit=1`, { cache: "no-store" }).then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as Recipe;
        setRecipe(body);
        if (body.exportStatus === "ready") setNotice("De bewerkte video staat klaar.");
        if (body.exportStatus === "failed") setNotice(body.exportMessage || "De export is niet gelukt.");
      });
    }, 1500);
    return () => window.clearInterval(handle);
  }, [mediaUrl, recipe?.exportStatus]);

  const duration = recipe?.durationSeconds ?? videoMetadata?.duration ?? 0;
  const movingEnd = edit.trimEnd ?? duration;
  const cut = movingEnd + edit.freezeSeconds;
  const voiceSeconds = voiceLength && voiceLength.id === edit.voiceAssetId ? voiceLength.seconds :
    audioChoices.find(a=>a.id===edit.voiceAssetId)?.seconds ?? 0;
  const voiceOffset = Math.max(0, edit.voiceStart - edit.trimStart);
  const clip = Math.max(.1, cut - edit.trimStart);
  const card = edit.layers.find(l => l.endCard && hasCaption(l.text));
  const extra = card ? card.cardSeconds ?? 3 : 0;
  const total = clip + extra;
  const musicEnd = Math.min(total,edit.musicEnd ?? total);
  const voiceKey = JSON.stringify([assetId,speaker,language,script]);
  const extension = extra + edit.freezeSeconds;
  const [playing, setPlaying] = useState(false);
  const [tail, setTail] = useState(false);
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !playing || plain) return;
    let id: number;
    function frame() {
      if (!video || video.paused) return;
      if (video.currentTime >= movingEnd) {
        video.pause();
        video.currentTime = Math.max(edit.trimStart, movingEnd - .001);
        setTail(extension > 0);
        return;
      }
      setTime(video.currentTime);
      id = requestAnimationFrame(frame);
    }
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [playing, plain, movingEnd, extension, edit.trimStart]);

  useEffect(() => {
    if (!tail || !extension || plain) return;
    const start = performance.now();
    let id: number;
    function tick(now: number) {
      const elapsed = (now - start) / 1000;
      setTime(movingEnd + Math.min(extension - .001, elapsed));
      if (elapsed < extension) id = requestAnimationFrame(tick);
      else setTail(false);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [tail, extension, movingEnd, plain]);

  function seek(t: number) {
    setPlain(false);
    setTail(false);
    const video = videoRef.current;
    video?.pause();
    if (video) video.currentTime = Math.max(0, Math.min(movingEnd - .001, t));
    setTime(t);
  }

  function dragBlock(event: React.PointerEvent<HTMLButtonElement>, layer: StudioEditLayer) {
    const node = event.currentTarget;
    const width = node.parentElement!.getBoundingClientRect().width;
    const edge = (event.target as HTMLElement).dataset.edge;
    const origin = event.clientX;
    const a = Math.max(0, layer.start - edit.trimStart);
    const b = Math.min(clip, layer.end - edit.trimStart);
    if (b <= a) return;
    node.setPointerCapture(event.pointerId);
    node.onpointermove = e => {
      const delta = Math.round((e.clientX - origin) / width * total * 10) / 10;
      const shift = Math.max(-a, Math.min(clip - b, delta));
      const from = edge === "left" ? Math.max(0, Math.min(b - .2, a + delta)) : edge ? a : a + shift;
      const to = edge === "right" ? Math.min(clip, Math.max(a + .2, b + delta)) : edge ? b : b + shift;
      const start = edit.trimStart + from, end = edit.trimStart + to;
      updateLayer(layer.id, { start, end });
      seek(edge === "right" ? end - .05 : start + .05);
    };
    node.onlostpointercapture = () => { node.onpointermove = null; };
  }

  const visible = useMemo(
    () => (plain ? [] : timedLayers(edit.layers, edit.trimStart, cut).filter(layer => layerVisibleAt(layer, time))),
    [edit.layers, edit.trimStart, cut, plain, time]
  );

  useEffect(() => {
    if (videoRef.current) videoRef.current.volume = plain ? 1 : edit.originalVolume;
  }, [plain, edit.originalVolume, access]);

  useEffect(() => {
    const at = time - edit.trimStart;
    const active = !plain && (playing || tail);
    const voice = narration.current;
    const music = soundtrack.current;
    const speaking = !!voice && at >= voiceOffset && at < voiceOffset + voice.duration;
    function sync(node: HTMLAudioElement | null, seconds: number, gain: number) {
      if (!node || !Number.isFinite(node.duration) || !node.duration) return;
      node.volume = Math.max(0, Math.min(1, gain));
      if (!active || seconds < 0 || (!node.loop && seconds >= node.duration)) { node.pause(); return; }
      const target = seconds % node.duration;
      if (Math.abs(node.currentTime-target) > .12) node.currentTime = target;
      if (node.paused) void node.play().catch(() => setNotice("Controleer de audio-opname."));
    }
    sync(voice, at - voiceOffset, edit.voiceVolume);
    if (music && music.duration) {
      const position = at-edit.musicStart;
      const span = musicEnd-edit.musicStart;
      if (position < 0 || position >= span) { music.pause(); return; }
      const length = edit.loopMusic ? span : Math.min(span, music.duration);
      const level = Math.min(1, edit.fadeIn ? position / Math.min(edit.fadeIn,length/2) : 1,
        edit.fadeOut ? (length-position) / Math.min(edit.fadeOut,length/2) : 1);
      const speech = speaking || edit.speech.some(s => s.start <= time && time < s.end);
      sync(music, position, level * duckedMusicVolume(edit.musicVolume, edit.duckMusic && speech));
    }
  }, [edit, time, playing, tail, plain, musicEnd, voiceOffset]);

  function syncPreview(video: HTMLVideoElement) {
    if (plain || video.paused) return;
    if (video.currentTime < edit.trimStart || video.currentTime >= movingEnd) video.currentTime = edit.trimStart;
  }

  function updateLayer(id: string, patch: Partial<StudioEditLayer>) {
    setEdit((current) => ({
      ...current,
      layers: current.layers.map((layer) => (layer.id === id ? { ...layer, ...patch } : layer)),
    }));
  }

  function focusLayer(layer: StudioEditLayer) {
    setSelected(layer.id);
    setPanel(layer.kind === "subtitle" ? "subtitle" : "text");
    seek(layer.endCard ? cut : Math.min(cut - .02, Math.max(edit.trimStart, layer.start) + .05));
  }

  async function orderVoice(confirmed:boolean) {
    if (voiceBusy || !speakers.includes(speaker) || !script.trim() || (confirmed && quote?.key!==voiceKey)) return;
    setVoiceBusy(true);
    setVoiceMessage("");
    try {
      const response=await fetch(mediaUrl,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({op:confirmed?"voice-order":"voice-quote",speaker,language,script,confirmed,
          ...(confirmed && quote ? {hc:quote.hc,token:quote.token,expires:quote.expires} : {})})});
      const data=await response.json();
      if (!response.ok) {setVoiceMessage(data.messageNl || "Geen bevestiging ontvangen. Controleer je bibliotheek.");return;}
      if (!confirmed) { setQuote({...data,key:voiceKey});return; }
      if (!data.id) throw new Error();
      const name=speaker+" · "+language+" · "+script.slice(0,32);
      setAudioChoices(items=>[...items.filter(a=>a.id!==data.id),{id:data.id,name}]);
      setEdit(current=>({...current,voiceAssetId:data.id,voiceLanguage:language,voiceChoice:speaker,duckMusic:true}));
      setQuote(null);
      setVoiceMessage("Opname toegevoegd. Controleer de timing voor export.");
    } catch {setVoiceMessage("Niet bevestigd. Controleer eerst je bibliotheek.");}
    finally {setVoiceBusy(false);}
  }

  function dragAudio(event:React.PointerEvent<HTMLButtonElement>,voice:boolean) {
    const node=event.currentTarget, origin=event.clientX, width=node.parentElement!.getBoundingClientRect().width;
    const start=voice?voiceOffset:edit.musicStart;
    const length=voice?voiceSeconds:musicEnd-start;
    node.setPointerCapture(event.pointerId);
    node.onpointermove=e=>{
      const at=Math.max(0,Math.min(total-.1,Math.round((start+(e.clientX-origin)/width*total)*10)/10));
      setEdit(current=>voice ? {...current,voiceStart:edit.trimStart+at} :
        {...current,musicStart:at,musicEnd:edit.musicEnd==null?null:Math.min(total,at+length)});
      seek(edit.trimStart+at);
    };
    node.onlostpointercapture=()=>{node.onpointermove=null;};
    setPanel("audio");
  }

  function adjustManually(instruction = "") {
    let next = edit;
    if (linesDirty) {
      next = applyOwnLines({ edit, lines: ownLines.split("\n"), duration, frameW: frame.w, frameH: frame.h });
      setLinesDirty(false);
      setOwnLines("");
    }
    if (!next.layers.some(l => l.kind === "text") && !instruction) {
      addLayer("text");
      return;
    }
    if (instruction && /laatste .*beeld|\beva\b|uitspreken/i.test(instruction)) {
      const plan = montageInstruction(next,instruction,duration,voiceSeconds ?? 0);
      if (!plan) { setNotice("Opdracht niet toegepast. Controleer de duur, teksten en vaste lagen of stel de montage handmatig in."); return; }
      setEdit(plan);
      focusLayer(plan.layers[0]);
      if (/\beva\b|voice-over|uitspreken/i.test(instruction)) {
        const voice=speakers.find(name=>new RegExp("\\b"+name+"\\b","i").test(instruction)) ?? "";
        const line=instruction.match(/(?:zeggen|inspreken|uitspreken|voice-over)\s*:\s*["“]([^"”]+)["”]/i)?.[1] ??
          plan.layers.filter(l=>!l.cta).map(l=>l.text).join(" ");
        setScript(line);
        setLanguage(/engels|\byour\b|\bthe\b/i.test(instruction)?"en":"nl");
        setSpeaker(voice);
        setQuote(null);
        setPanel("audio");
      }
      setNotice([`Montagevoorstel · ${plan.trimEnd}s video + ${plan.freezeSeconds}s stilbeeld met CTA · 0 HC.`,
        plan.voiceAssetId ? `Gekozen opname vanaf ${plan.voiceStart}s.` : "Kies een opname of vraag de stemprijs op. Er is nog geen stem besteld.",
        plan.musicAssetId ? `Muziek met ${plan.fadeOut}s fade-out.` : "Nog geen muziek geselecteerd."].join(" "));
      return;
    }
    const changed = instruction ? applyEditCommand(next, instruction, duration) : next;
    const target = changed.layers.find((l,i) => JSON.stringify(l) !== JSON.stringify(next.layers[i]))
      ?? changed.layers.find(l => l.id === selected) ?? changed.layers.find(l => l.kind === "text");
    setEdit({ ...changed, placement: "manual" });
    if (target) focusLayer(target);
    if (!instruction) document.getElementById("editor-manual-layers")?.scrollIntoView({ block: "nearest" });
    if (instruction && JSON.stringify(next) === JSON.stringify(changed)) {
      setNotice("Geen wijziging. Probeer ‘linksboven’, ‘naar rechts’ of ‘tweede tekst groter’.");
    } else {
      setNotice(instruction ? "Opdracht toegepast." : "Sleep de tekst in beeld of wijzig de instellingen per tekst.");
    }
  }

  function addLayer(kind: "text" | "subtitle", cta = false, card = false, still = false) {
    const end = still || !cta ? cut : movingEnd;
    const now = Number(videoRef.current?.currentTime.toFixed(1) ?? 0);
    const start = still ? movingEnd : cta ? Math.max(edit.trimStart, end - (card ? 2 : SERIES_FOLLOW_CTA_SECONDS))
      : Math.max(edit.trimStart, now >= end - 0.2 ? edit.trimStart : now);
    const layer: StudioEditLayer = {
      id: layerId(),
      kind,
      cta, language: edit.overlayLanguage, endCard: card ? "studio" : undefined, cardSeconds: card ? 3 : undefined, locked: cta,
      text: still ? "studio.homecheff.eu" : card ? (edit.overlayLanguage === "en" ? "Create AI videos" : edit.overlayLanguage === "fr" ? "Créez des vidéos IA" : "Maak AI-video’s") : cta ? (edit.overlayLanguage === "en" ? "Follow us for more episodes!" : edit.overlayLanguage === "fr" ? "Suivez-nous pour plus d’épisodes !" : DEFAULT_SERIES_FOLLOW_CTA) : "",
      x: 0.5,
      y: still ? .82 : cta ? 0.5 : kind === "subtitle" ? 0.82 : 0.22,
      start,
      end: cta ? end : Math.min(end || start + 3, start + 3),
      size: kind === "subtitle" ? 3 : 4,
    };
    setEdit((current) => ({ ...current, layers: [...current.layers, layer].slice(0, 8) }));
    focusLayer(layer);
    setPanel(kind === "subtitle" ? "subtitle" : "text");
  }

  async function exportVideo(clean: boolean) {
    if (!clean && (voiceBusy || (edit.voiceAssetId && voiceOffset+voiceSeconds>total+.05) || (edit.musicAssetId && musicEnd-edit.musicStart<.05))) {
      setNotice("Controleer de audiotiming en verleng zo nodig het eindbeeld."); setPanel("audio"); return;
    }
    if (linesDirty) { setNotice("Kies eerst Zelf aanpassen of Automatisch plaatsen om je teksten toe te passen."); return; }
    if (!exportKey.current || recipe?.exportStatus !== "rendering") {
      exportKey.current = `edit-${Date.now().toString(36)}${clean ? "c" : "v"}`;
    }
    setNotice(clean ? "Schone export loopt op de server." : "Export loopt op de server. Je kunt dit scherm sluiten.");
    const saved = await fetch(mediaUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ edit }),
    }).catch(() => null);
    if (!saved?.ok) {
      setNotice("Wijzigingen zijn niet opgeslagen. De export is niet gestart.");
      return;
    }
    savedEdit.current = JSON.stringify(edit);
    const params = new URLSearchParams(window.location.search);
    const origin = params.has("projectId") ? { projectId: params.get("projectId"), version: Number(params.get("version")) } : undefined;
    const response = await fetch(mediaUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "export", exportKey: exportKey.current, clean, origin }),
    }).catch(() => null);
    const body = (await response?.json().catch(() => null)) as { status?: string; messageNl?: string } | null;
    if (!response?.ok) setNotice(body?.messageNl || "De export is niet gestart.");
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

  function shownText(source = edit): string {
    const stored = source.layers.filter(layer => layer.kind === "text" && !layer.cta && !layer.endCard && hasCaption(layer.text)).map((layer) => layer.text).join("\n");
    if (linesDirty) return ownLines;
    return stored;
  }

  async function placeLines() {
    if (reading) return;
    setReading(true);
    let working = edit;
    if (working.analysisSource !== "detected") {
      setNotice("Het beeld wordt lokaal gelezen. Dit gebruikt geen credits.");
      try {
        const response = await fetch(`/api/studio/library/media/${assetId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ op: "local-vision" }),
        });
        const body = (await response.json().catch(() => null)) as {
          subjects?: StudioMediaEdit["subjects"];
          analysisKey?: string;
          backgroundLuma?: number | null;
          note?: string;
        } | null;
        if (response.ok && body?.subjects) {
          working = {
            ...working,
            subjects: body.subjects,
            analysisSource: body.subjects.length > 0 ? "detected" : working.analysisSource,
            analysisKey: body.analysisKey ?? working.analysisKey,
            backgroundLuma: typeof body.backgroundLuma === "number" ? body.backgroundLuma : working.backgroundLuma,
          };
        }
        if (body?.note) setNotice(body.note);
      } catch {
        setNotice("Het beeld is niet gelezen. De tekst is geplaatst zonder herkende gebieden.");
      }
    }
    const frame = frameForFormat(working.format, recipe?.width ?? 1280, recipe?.height ?? 720);
    const lines = shownText(working).split("\n");
    const next = applyOwnLines({
      edit: working,
      lines,
      duration,
      blocked: working.subjects,
      frameW: frame.w,
      frameH: frame.h,
      shots: recipe?.shots,
    });
    setEdit(next);
    const placed = next.layers.find(layer => layer.kind === "text" && !layer.endCard && !layer.cta);
    if (placed) focusLayer(placed);
    setOwnLines(next.layers.filter((layer) => layer.kind === "text").map((layer) => layer.text).join("\n"));
    setLinesDirty(false);
    setReading(false);
  }

  function protectHere() {
    const layer = edit.layers.find((item) => item.id === selected);
    const frame = frameForFormat(edit.format, recipe?.width ?? 1280, recipe?.height ?? 720);
    if (!layer) {
      setEdit((current) => protectArea(current, {
        x: 0.62,
        y: 0.28,
        w: 0.28,
        h: 0.42,
        start: time,
        end: Math.max(time + 0.4, Math.min(duration || time + 2, time + 2)),
      }));
      setNotice("Dit gebied blijft vrij van automatische tekst.");
      return;
    }
    const measured = measureCustomerText({ text: layer.text, size: layer.size, frameW: frame.w, frameH: frame.h, maxWidth: 0.62 });
    setEdit((current) => protectArea(current, {
      x: Math.max(0, layer.x - measured.width / 2),
      y: Math.max(0, layer.y - measured.height / 2),
      w: measured.width,
      h: measured.height,
      start: layer.start,
      end: layer.end,
    }));
  }

  async function readPicture() {
    setReading(true);
    setNotice("Het beeld wordt lokaal gelezen. Dit gebruikt geen credits.");
    const response = await fetch(`/api/studio/library/media/${assetId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "local-vision" }),
    }).catch(() => null);
    const body = (await response?.json().catch(() => null)) as {
      failed?: boolean;
      note?: string;
      subjects?: StudioMediaEdit["subjects"];
      analysisKey?: string;
      backgroundLuma?: number | null;
      source?: string;
    } | null;
    setReading(false);
    if (!response?.ok || !body) {
      setNotice("Het beeld is niet gelezen.");
      return;
    }
    if (body.failed || !body.subjects || body.subjects.length === 0) {
      setNotice(body.note || "Er is geen voorwerp herkend. Je kunt zelf een gebied aangeven.");
      return;
    }
    setEdit((current) => ({
      ...current,
      subjects: body.subjects ?? current.subjects,
      analysisSource: "detected",
      analysisKey: body.analysisKey ?? current.analysisKey,
      backgroundLuma: typeof body.backgroundLuma === "number" ? body.backgroundLuma : current.backgroundLuma,
    }));
    setNotice(body.note || "Herkende gebieden zijn beschermd.");
  }

  if (access !== "ready" || !recipe) {
    if (access === "loading" || access === "ready") return <p>Editor laden…</p>;
    return <StudioAccessNotice problem={access} retryHref={studioLibraryMediaEditorHref(assetId)} backHref="/studio/app/library/media" />;
  }
  const image = recipe.mimeType.startsWith("image/");
  const latest = recipe.exports[recipe.exports.length - 1];
  const frame = frameForFormat(edit.format, recipe.width ?? videoMetadata?.width ?? 1280, recipe.height ?? videoMetadata?.height ?? 720);

  return (
    <main className="s2-editor">
      <div className="s2-lib-head">
        <strong>{recipe.title}</strong>
        <span data-testid="editor-save-state">{saveState}</span>
      </div>
      {!plain && edit.voiceAssetId && <audio key={edit.voiceAssetId} ref={narration} preload="auto" onLoadedMetadata={e=>{
        if(edit.voiceAssetId && Number.isFinite(e.currentTarget.duration)) setVoiceLength({id:edit.voiceAssetId,seconds:e.currentTarget.duration});
      }} src={customerLibraryMediaUrl(edit.voiceAssetId)} />}
      {!plain && edit.musicAssetId ? <audio ref={soundtrack} loop={edit.loopMusic} preload="metadata" src={edit.musicAssetId.startsWith("cc0:") ? `/api/studio/free-music/asset/${encodeURIComponent(edit.musicAssetId.slice(4))}?kind=master` : customerLibraryMediaUrl(edit.musicAssetId)}
        onLoadedMetadata={() => { if (videoRef.current) syncPreview(videoRef.current); }} /> : null}
      <div className={image ? "s2-stack" : "s2-cut"}>
      <div className="s2-monitor">
      <div className="s2-media-stage">
        <div className="s2-media-canvas" ref={stageRef} style={{ aspectRatio: `${frame.w} / ${frame.h}`, ["--s2-ar" as string]: String(frame.w / frame.h) }}>
        {image ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={recipe.originalUrl} alt={recipe.title} />
          </>
        ) : (
          <video
            ref={videoRef}
            src={recipe.originalUrl}
            controls
            playsInline
            onLoadedMetadata={(event) => {
              const { duration, videoWidth, videoHeight } = event.currentTarget;
              if (Number.isFinite(duration) && duration > 0 && videoWidth > 0 && videoHeight > 0) {
                setVideoMetadata({ duration, width: videoWidth, height: videoHeight });
              }
            }}
            onPlay={event => { setPlaying(true); setTail(false); syncPreview(event.currentTarget); }}
            onEnded={() => { if (!plain && extension) setTail(true); }}
            onSeeked={event => syncPreview(event.currentTarget)}
            onPause={() => setPlaying(false)}
            onTimeUpdate={({currentTarget}) => {
              if (plain || (!tail && currentTarget.paused && time < movingEnd && currentTarget.currentTime < movingEnd)) setTime(currentTarget.currentTime);
            }}
          />
        )}
        {showSafe ? <div className="s2-safe" style={{ inset: `${safeMargin() * 100}%` }} /> : null}
        {showSafe ? edit.subjects.filter((region) => time >= region.start && time < region.end).map((region, index) => (
          <div
            key={`protect-${index}`}
            className="s2-protect"
            style={{ left: `${region.x * 100}%`, top: `${region.y * 100}%`, width: `${region.w * 100}%`, height: `${region.h * 100}%` }}
          >
            {english ? "No text" : "Geen tekst"}
          </div>
        )) : null}
        {!plain && edit.logo && time >= edit.logo.start && time < Math.min(cut, edit.logo.end) &&
          <div style={{position:"absolute",left:edit.logo.x*100+"%",top:edit.logo.y*100+"%",width:edit.logo.scale*100+"%",aspectRatio:"1",transform:"translate(-50%,-50%)",background:`center/100% 100% url("${customerLibraryMediaUrl(edit.logo.assetId)}")`,zIndex:3,pointerEvents:"none"}} />}
        {visible.filter(l => l.endCard).map(l => <div key={l.id} aria-hidden style={{position:"absolute", inset:0, pointerEvents:"none",
          background: `center / contain no-repeat url("data:image/svg+xml,${encodeURIComponent(closingArtwork(l, frame.w, frame.h))}")`}} />)}
        {visible.filter(l => !l.endCard).map((layer) => {
          const measured = measureCustomerText({ text: layer.text, size: layer.size, frameW: frame.w, frameH: frame.h, maxWidth: layer.kind === "subtitle" ? 0.84 : 0.62 });
          const style = layer.kind === "text" && !layer.endCard ? edit.textStyle : "";
          const look = customerTextLook(style, edit.backgroundLuma ?? 40);
          const anchor = containedAnchor(layer.x, layer.kind === "subtitle" ? Math.max(layer.y, 0.72) : layer.y, measured.width, measured.height, safeMargin());
          return (
          <button
            key={layer.id}
            type="button"
            className={`s2-layer${selected === layer.id ? " is-on" : ""} ${look.animation === "slide" ? "is-slide" : "is-fade"}`}
            style={{
              opacity: playing || tail ? Math.max(0,Math.min(1,(time-layer.start)/.25,(layer.end-time)/.25)) : 1,
              animation:"none",
              left: `${anchor.x * 100}%`,
              top: `${anchor.y * 100}%`,
              width: `${Math.round(measured.width * 100)}%`,
              fontSize: `${(fontPixels(layer.size, frame.w, frame.h) / frame.w) * 100}cqw`,
              lineHeight: 1.25,

              color: layerColor(layer, style) ?? look.color,
              fontFamily: "Arial, sans-serif", fontWeight: 700, textAlign: layer.align ?? "center",
              whiteSpace: "pre",
              background: look.background,
              textShadow: layer.shadow == null ? look.shadow : layer.shadow ? "2px 2px 0 rgba(0,0,0,.8)" : "none",
              borderRadius: 6,
              padding: look.background === "transparent" ? 0 : "2px 6px",
            }}
            onPointerDown={() => {
              const bounds = stageRef.current?.getBoundingClientRect();
              if (!bounds) return;
              setSelected(layer.id); setPanel(layer.kind === "subtitle" ? "subtitle" : "text");
              const move = (next: PointerEvent) => {
                const x = Math.min(1, Math.max(0, (next.clientX - bounds.left) / bounds.width));
                const y = Math.min(1, Math.max(0, (next.clientY - bounds.top) / bounds.height));
                setEdit((current) => ({
                  ...current,
                  placement: "manual",
                  layers: current.layers.map((item) => item.id === layer.id ? { ...item, x, y, locked: true } : item),
                }));
              };
              const up = () => {
                window.removeEventListener("pointermove", move);
                window.removeEventListener("pointerup", up);
              };
              window.addEventListener("pointermove", move);
              window.addEventListener("pointerup", up);
            }}
          >
            {measured.lines.join("\n")}
          </button>
          );
        })}
        </div>
      </div>
      {!image && <div className="s2-tracks">
        <div data-testid="editor-clock">
          <button type="button" onClick={() => { seek(edit.trimStart); void videoRef.current?.play(); }}>▶ Start</button>
          <input aria-label="Afspeelpositie" type="range" min={0} max={total} step={.01}
            value={Math.max(0, time-edit.trimStart)} onChange={e => seek(edit.trimStart + Math.min(total-.001, Number(e.target.value)))} />
          {Math.max(0,time-edit.trimStart).toFixed(1)} / {total.toFixed(1)}s
        </div>
        <div style={{gap:0}}>
          <button style={{width:(clip-edit.freezeSeconds)/total*100+"%"}} onClick={() => {setPanel("trim"); seek(edit.trimStart);}}>Video · {(clip-edit.freezeSeconds).toFixed(1)}s</button>
          {edit.freezeSeconds > 0 && <button style={{width:edit.freezeSeconds/total*100+"%"}} onClick={() => {setPanel("trim");seek(movingEnd);}}>Stil · {edit.freezeSeconds}s</button>}
        </div>
        {edit.layers.filter(l => !l.endCard && !l.cta).map(l =>
          <div key={l.id}><button className="s2-block" aria-pressed={selected === l.id} onClick={() => focusLayer(l)}
            style={{marginLeft:Math.min(95,Math.max(0,l.start-edit.trimStart)/total*100)+"%",width:Math.max(0,Math.min(l.end,cut)-Math.max(l.start,edit.trimStart))/total*100+"%"}}
            onPointerDown={e => {focusLayer(l);dragBlock(e,l);}}>
            <span data-edge="left">‹</span><b>{l.text || "…"}</b><span data-edge="right">›</span>
          </button></div>)}
        <div><button style={{width:"100%"}} onClick={() => setPanel("audio")}>Audio</button></div>
        {edit.voiceAssetId && <div><button className="s2-block" onPointerDown={e=>dragAudio(e,true)} onClick={()=>setPanel("audio")}
          style={{marginLeft:100*voiceOffset/total+"%",width:100*Math.max(0,Math.min(total-voiceOffset,voiceSeconds))/total+"%"}}>Stem · {voiceSeconds.toFixed(1)}s</button></div>}
        {edit.musicAssetId && <div><button className="s2-block" onPointerDown={e=>dragAudio(e,false)} onClick={()=>setPanel("audio")}
          style={{marginLeft:100*edit.musicStart/total+"%",width:100*Math.max(0,musicEnd-edit.musicStart)/total+"%"}}>Muziek</button></div>}
        {edit.layers.filter(l => l.endCard || l.cta).map(l => <div key={l.id}>
          <button aria-pressed={selected === l.id} onClick={() => focusLayer(l)}
            style={{marginLeft:(l.endCard ? clip : Math.max(0,l.start-edit.trimStart))/total*100+"%", width:(l.endCard ? extra : Math.max(0,Math.min(cut,l.end)-Math.max(l.start,edit.trimStart)))/total*100+"%"}}>CTA</button>
        </div>)}
      </div>}
      </div>
      <div className="s2-stack">
      <div className="s2-actions" role="tablist">
        {image ? <button type="button" className="s2-quiet" onClick={() => setPanel("crop")}>Uitsnede</button> : null}
        {!image ? <button type="button" className="s2-quiet" onClick={() => setPanel("trim")}>Bewerken</button> : null}
        <button type="button" className="s2-quiet" onClick={() => {setSelected(null); setPanel("text");}}>Tekst</button>
        {!image ? <button type="button" className="s2-quiet" onClick={() => setPanel("subtitle")}>Ondertiteling</button> : null}
        {!image ? <button type="button" className="s2-quiet" onClick={() => setPanel("audio")}>Audio</button> : null}
        <button type="button" className="s2-quiet" onClick={() => setPanel("logo")}>Elementen</button>
      </div>
      {panel === "trim" && !image ? (
        <div className="s2-stack">
          <label className="s2-field">Begin
            <input type="range" min={0} max={Math.max(0,movingEnd-.4)} step={0.1} value={edit.trimStart} onChange={event => {const trimStart = Number(event.target.value); setEdit({...edit,trimStart});seek(trimStart);}} />
          </label>
          <label className="s2-field">Einde
            <input type="range" min={edit.trimStart+.4} max={duration || 1} step={0.1} value={movingEnd} onChange={event => {const trimEnd = Number(event.target.value); setEdit({...edit,trimEnd});seek(trimEnd-.04);}} />
          </label>
          <label className="s2-field">Laatste beeld stilzetten (seconden)
            <input type="number" min={0} max={30} step={.1} value={edit.freezeSeconds} onChange={event => {
              const freezeSeconds = Math.max(0,Math.min(30,Number(event.target.value)));
              setEdit({...edit,freezeSeconds,layers:edit.layers.map(l => l.cta && !l.endCard && l.start === movingEnd && l.end === cut ? {...l,end:movingEnd+freezeSeconds} : l),
                logo:edit.logo && edit.logo.end === cut ? {...edit.logo,end:movingEnd+freezeSeconds} : edit.logo});
              seek(movingEnd-.001);
            }} />
          </label>
          <p className="s2-muted">{edit.trimStart.toFixed(1)}s tot {(edit.trimEnd ?? duration).toFixed(1)}s</p>
        </div>
      ) : null}
      {panel === "text" || panel === "subtitle" || panel === "logo" ? (
        <div className="s2-stack">
          {panel === "text" ? (
            <details key={selected ?? "new"} open={!selected || linesDirty}><summary>Teksten plaatsen en regie</summary><div className="s2-stack">
              <label className="s2-field">Opdracht
                <textarea placeholder="Bijv. linksboven of tweede tekst groter" value={command} onChange={(event) => setCommand(event.target.value)} />
              </label>
              <button type="button" className="s2-quiet" disabled={!command.trim()} onClick={() => adjustManually(command.trim())}>Opdracht toepassen</button>
              <label className="s2-field">{english ? "My texts" : "Mijn teksten"}
                <textarea value={shownText()} onChange={(event) => { setLinesDirty(true); setOwnLines(event.target.value); }} />
              </label>
              <div className="s2-actions">
                <button type="button" className="s2-primary" data-testid="editor-auto-place" disabled={reading} onClick={() => void placeLines()}>{reading ? (english ? "Working…" : "Bezig…") : (english ? "Place automatically" : "Automatisch plaatsen")}</button>
                <button type="button" className="s2-quiet" onClick={() => adjustManually()}>{english ? "Adjust myself" : "Zelf aanpassen"}</button>
                <button type="button" className="s2-quiet" onClick={() => {
                  if (!selected) {
                    setNotice("Kies eerst een tekst in het beeld.");
                    return;
                  }
                  setEdit((current) => ({ ...current, layers: current.layers.map((item) => item.id === selected ? { ...item, locked: true } : item) }));
                  setNotice("Deze tekst blijft staan.");
                }}>{english ? "Lock" : "Vastzetten"}</button>
              </div>
              <p className="s2-muted">{[timingNote(edit.timingBasis, edit.analysisSource), edit.placementNote].filter(Boolean).join(" ")}</p>
              <label className="s2-field">{english ? "Style" : "Stijl"}
                <select value={edit.textStyle} onChange={(event) => {
                    setEdit({ ...edit, textStyle: event.target.value });
                    const target = edit.layers.find(l => l.id === selected && !l.endCard) ?? edit.layers.find(l => l.kind === "text" && !l.endCard);
                    if (target) focusLayer(target);
                  }}>
                  <option value="">{english ? "Automatic" : "Automatisch"}</option>
                  {CUSTOMER_TEXT_LOOKS.map((look) => <option key={look.id} value={look.id}>{english ? look.en : look.nl}</option>)}
                </select>
              </label>
              <details>
                <summary>Beeld en bescherming</summary>
                <label className="s2-field">Formaat
                  <select value={edit.format} onChange={(event) => setEdit({ ...edit, format: event.target.value as StudioMediaEdit["format"] })}>
                    <option value="original">Origineel</option>
                    <option value="16:9">16:9</option>
                    <option value="9:16">9:16</option>
                    <option value="1:1">1:1</option>
                    <option value="4:5">4:5</option>
                  </select>
                </label>
                <label className="s2-field">Veilige randen
                  <input type="checkbox" checked={showSafe} onChange={(event) => setShowSafe(event.target.checked)} />
                </label>
                <div className="s2-actions">
                  <button type="button" className="s2-quiet" disabled={reading} onClick={() => void readPicture()}>{reading ? "Bezig met lezen" : "Lees het beeld"}</button>
                  <button type="button" className="s2-quiet" onClick={() => protectHere()}>Hier geen tekst plaatsen</button>
                </div>
              </details>
              <label className="s2-field">Tekst in beeld
                <select value={edit.overlayLanguage} onChange={event => {const language = event.target.value; setEdit({...edit, overlayLanguage:language, layers:edit.layers.map(l => l.endCard ? {...l, language} : l)});}}>
                  <option value="nl">Nederlands</option>
                  <option value="en">Engels</option>
                  <option value="fr">Frans</option>
                </select>
              </label>
            </div></details>
          ) : null}
          {panel === "text" && !image ? <button type="button" className="s2-quiet"
            disabled={!duration || edit.layers.length >= 8} onClick={() => addLayer("text", true)}>CTA over bestaande beelden</button> : null}
          {panel === "text" && !image && edit.freezeSeconds > 0 && <button type="button" className="s2-quiet" disabled={edit.layers.length>=8}
            onClick={() => addLayer("text",true,false,true)}>CTA op stilstaand beeld</button>}
          {panel === "text" && !image && !edit.layers.some(l => l.endCard) ? <button type="button" className="s2-quiet"
            disabled={!duration || edit.layers.length >= 8} onClick={() => addLayer("text", true, true)}>CTA-eindscherm toevoegen (+3s)</button> : null}
          {panel !== "logo" ? (
            <button type="button" className="s2-primary" data-testid={panel === "subtitle" ? "editor-add-subtitle" : "editor-add-text"} onClick={() => addLayer(panel === "subtitle" ? "subtitle" : "text")}>
              {panel === "subtitle" ? "Ondertitel toevoegen" : "Tekst toevoegen"}
            </button>
          ) : (
            <label className="s2-field">Logo
              <select value={edit.logo?.assetId ?? ""} onChange={(event) => setEdit({ ...edit, logo: event.target.value ? { assetId: event.target.value, x: 0.82, y: 0.16, start: 0, end: cut || 1, scale: 0.18 } : null })}>
                <option value="">Geen</option>
                {imageChoices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
          )}
          <div id="editor-manual-layers" />
          {edit.layers.filter(layer => layer.kind === panel && (image || layer.id === selected)).map((layer) => (
            <div key={layer.id} className="s2-stack">
              <button type="button" className="s2-quiet" onClick={() => focusLayer(layer)}>{layer.endCard ? "Eindscherm bekijken" : "Tekst bekijken"}</button>
              <input maxLength={180} onFocus={() => focusLayer(layer)} value={layer.text} aria-label="Tekst" onChange={(event) => updateLayer(layer.id, { text: event.target.value })} />
              {!layer.endCard && <>
              <label className="s2-field">Lettergrootte<input type="range" min={1} max={8} step={0.25} value={layer.size} onChange={e => updateLayer(layer.id, { size: Number(e.target.value) })} /></label>
              <label className="s2-field">Kleur<input type="color" value={layerColor(layer, edit.textStyle) ?? customerTextLook(edit.textStyle, edit.backgroundLuma ?? 40).color}
                onChange={e => updateLayer(layer.id, { color: e.target.value })} /></label>
              {(["x", "y"] as const).map(axis => <label key={axis} className="s2-field">{axis === "x" ? "Horizontaal" : "Verticaal"}
                <input type="range" min={0} max={1} step={0.01} value={layer[axis]} onChange={e => updateLayer(layer.id, { [axis]: Number(e.target.value) })} /></label>)}
              <label className="s2-field">Uitlijning<select value={layer.align ?? "center"} onChange={e => updateLayer(layer.id, { align: e.target.value as StudioEditLayer["align"] })}>
                <option value="left">Links</option><option value="center">Midden</option><option value="right">Rechts</option></select></label>
              <label className="s2-field">Schaduw<input type="checkbox" checked={layer.shadow ?? (customerTextLook(layer.endCard ? "" : edit.textStyle, edit.backgroundLuma ?? 40).shadow !== "none")} onChange={e => updateLayer(layer.id, { shadow: e.target.checked })} /></label>
              </>}
              {layer.endCard ? <>
                <label className="s2-field">Eindscherm<select value={layer.endCard} onChange={e => updateLayer(layer.id, { endCard: e.target.value === "studio" ? "studio" : "solid" })}>
                  <option value="solid">Effen</option><option value="studio">HomeCheff Studio · groen</option></select></label>
                <label className="s2-field">Extra seconden<input type="number" step={0.1} min={0.5} max={15} value={layer.cardSeconds ?? 2}
                  onChange={e => updateLayer(layer.id, { cardSeconds: Math.min(15, Math.max(0.5, Number(e.target.value))) })} /></label>
              </> : <>
              <label className="s2-field">Van
                <input type="number" step={0.1} min={0} max={clip} value={Number((layer.start - edit.trimStart).toFixed(2))} onChange={event => {const start = edit.trimStart + Number(event.target.value); updateLayer(layer.id, { start }); seek(start+.02);}} />
              </label>
              <label className="s2-field">Tot
                <input type="number" step={0.1} min={0} max={clip} value={Number((layer.end - edit.trimStart).toFixed(2))} onChange={event => {const end = edit.trimStart + Number(event.target.value); updateLayer(layer.id, { end }); seek(end-.02);}} />
              </label>
              </>}
              <button type="button" className="s2-quiet" onClick={() => setEdit({ ...edit, layers: edit.layers.filter((item) => item.id !== layer.id) })}>Verwijder</button>
            </div>
          ))}
        </div>
      ) : null}
      {panel === "audio" ? (
        <div className="s2-stack">
          <label className="s2-field">Origineel geluid (gemengde bron)
            <input type="range" min={0} max={1} step={0.05} value={edit.originalVolume} onChange={(event) => setEdit({ ...edit, originalVolume: Number(event.target.value) })} />
          </label>
          {speakers.length>0 && <fieldset className="s2-stack" disabled={voiceBusy}>
            <legend>Nieuwe voice-over</legend>
            <label className="s2-field">Stem<select value={speaker} onChange={e=>{setSpeaker(e.target.value);setQuote(null);}}>
              <option value="">Kies een stem</option>{speakers.map(name=><option key={name}>{name}</option>)}</select></label>
            <label className="s2-field">Taal<select value={language} onChange={e=>{setLanguage(e.target.value);setQuote(null);}}>
              <option value="nl">Nederlands</option><option value="en">Engels</option><option value="fr">Frans</option>
              <option value="de">Duits</option><option value="es">Spaans</option></select></label>
            <label className="s2-field">Spreektekst<textarea maxLength={500} value={script} onChange={e=>{setScript(e.target.value);setQuote(null);}} /></label>
            <button type="button" className="s2-quiet" disabled={!speaker || !script.trim()} onClick={()=>void orderVoice(false)}>Prijs opvragen</button>
            {quote?.key===voiceKey && <button type="button" className="s2-primary" onClick={()=>void orderVoice(true)}>Bevestig en genereer · {quote.hc} HC</button>}
            <span role="status">{voiceBusy?"Bezig…":voiceMessage}</span>
          </fieldset>}
          <label className="s2-field">Voice-over uit eigen opnamen
            <select value={edit.voiceAssetId ?? ""} onChange={(event) => setEdit({ ...edit, voiceAssetId: event.target.value || null })}>
              <option value="">Geen</option>
              {audioChoices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          {edit.voiceAssetId && <>
            <label className="s2-field">Start opname (seconden)<input type="number" min={0} max={total} step={.1} value={Number(voiceOffset.toFixed(2))}
              onChange={e=>setEdit({...edit,voiceStart:edit.trimStart+Math.min(total,Math.max(0,Number(e.target.value)))})} /></label>
            {!!voiceSeconds && voiceOffset+voiceSeconds > total+.05 &&
              <button type="button" className="s2-quiet" disabled={voiceOffset+voiceSeconds-total+edit.freezeSeconds>30}
                onClick={()=>setEdit({...edit,freezeSeconds:Math.ceil((voiceOffset+Number(voiceSeconds)-total+edit.freezeSeconds)*10)/10})}>Eindbeeld verlengen tot einde opname</button>}
          </>}
          <label className="s2-field">Voice volume
            <input type="range" min={0} max={1} step={0.05} value={edit.voiceVolume} onChange={(event) => setEdit({ ...edit, voiceVolume: Number(event.target.value) })} />
          </label>
          <label className="s2-field">Muziek
            <select value={edit.musicAssetId ?? ""} onChange={(event) => setEdit({ ...edit, musicAssetId: event.target.value || null })}>
              <option value="">Geen</option>
              {catalogTracks.length>0 && <optgroup label="Studio · gratis CC0">{catalogTracks.map(track=><option key={track.id} value={"cc0:"+track.id}>{track.title}</option>)}</optgroup>}
              {audioChoices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="s2-field">Muziekvolume
            <input type="range" min={0} max={1} step={0.05} value={edit.musicVolume} onChange={(event) => setEdit({ ...edit, musicVolume: Number(event.target.value) })} />
          </label>
          {edit.musicAssetId && <>
            <label className="s2-field">Muziek vanaf (s)<input type="number" step={.1} min={0} max={musicEnd} value={edit.musicStart}
              onChange={e=>setEdit({...edit,musicStart:Math.max(0,Math.min(musicEnd-.1,Number(e.target.value)))})}/></label>
            <label className="s2-field">Muziek tot (s)<input type="number" step={.1} min={edit.musicStart} max={total} value={Number(musicEnd.toFixed(2))}
              onChange={e=>setEdit({...edit,musicEnd:Number(e.target.value)>=total?null:Math.max(edit.musicStart+.1,Number(e.target.value))})}/></label>
            <button type="button" className="s2-quiet" onClick={()=>setEdit({...edit,musicEnd:null,loopMusic:true})}>Doorlopen tot einde</button>
            <label className="s2-field">Muziek herhalen tot einde<input type="checkbox" checked={edit.loopMusic} onChange={e=>setEdit({...edit,loopMusic:e.target.checked})}/></label>
            {(["fadeIn","fadeOut"] as const).map(key=><label key={key} className="s2-field">{key==="fadeIn"?"Fade-in":"Fade-out"} muziek (s)
              <input type="number" min={0} max={10} step={.1} value={edit[key]} onChange={e=>setEdit({...edit,[key]:Math.min(10,Math.max(0,Number(e.target.value)))})}/></label>)}
          </>}
          <label className="s2-field">Muziek zachter tijdens de voice-over
            <input type="checkbox" checked={edit.duckMusic} onChange={(event) => setEdit({ ...edit, duckMusic: event.target.checked })} />
          </label>
          <p className="s2-muted">Montage en hergebruik · 0 HC.</p>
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
      </div></div>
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
          <div className="s2-player" data-testid="editor-export-frame">
            <video
              src={`/api/studio/library/media/${latest.id}`}
              controls
              playsInline
              data-testid="editor-export-player"
              onLoadedMetadata={(event) => {
                const node = event.currentTarget;
                if (node.videoWidth > 0 && node.videoHeight > 0) {
                  node.parentElement?.style.setProperty("--s2-ar", String(node.videoWidth / node.videoHeight));
                }
              }}
            />
          </div>
          <p><a href={`/api/studio/library/media/${latest.id}?download=1`}>Download</a></p>
        </section>
      ) : null}
      {recipe.exports.length > 0 ? (
        <section>
          <h2>Versies</h2>
          <div className="s2-actions">
            {recipe.exports.map((item) => (
              <a key={`${item.key}-${item.id}`} className="s2-quiet" href={studioLibraryMediaEditorHref(item.id)}>{item.title}</a>
            ))}
            <a className="s2-quiet" href={recipe.originalUrl}>Originele video</a>
          </div>
        </section>
      ) : null}
    </main>
  );
}
