"use client";

import { useEffect, useRef, useState } from "react";
import {
  SERGIO_DUTCH_PROFILE_ID,
  SERGIO_DUTCH_TRAINING_SCRIPT,
  TRAINING_MAX_SECONDS,
  TRAINING_MIN_SECONDS,
  estimateTrainingSeconds,
} from "@/lib/comedy-sergio-dutch-script";
import {
  deleteComedyVoiceDraft,
  readComedyVoiceDraft,
  saveComedyVoiceDraft,
} from "@/lib/comedy-voice-draft-store";
import {
  analyzeVoiceSamples,
  type VoiceSampleQuality,
} from "@/lib/comedy-voice-sample-quality";
import { formatCloneDurationLabel } from "@/lib/studio-voice-clone-quality";

const PROFILE_NAME = "Sergio Nederlands";
const ACCENT = "Mijn natuurlijke Nederlandse spreekstem, met mijn eigen accent en intonatie.";

function fileFromDraft(bytes: ArrayBuffer, mime: string): File {
  return new File([bytes], "sergio-nederlands.webm", { type: mime || "audio/webm" });
}

export function ComedyVoiceRecorder() {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [peak, setPeak] = useState(0);
  const [clipped, setClipped] = useState(false);
  const [checking, setChecking] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [quality, setQuality] = useState<VoiceSampleQuality | null>(null);
  const [qualityFile, setQualityFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void readComedyVoiceDraft(SERGIO_DUTCH_PROFILE_ID)
      .then((draft) => {
        if (cancelled || !draft) return;
        const next = fileFromDraft(draft.bytes, draft.mime);
        setFile(next);
        setConsent(draft.consent);
        setSavedAt(draft.savedAt);
        setPreviewUrl(URL.createObjectURL(next));
        setRestored(true);
      })
      .catch(() => {
        if (!cancelled) setError("De bewaarde opname kon niet worden geopend.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    const url = URL.createObjectURL(file);
    const context = new AudioContext();
    const target = file;
    void fetch(url)
      .then((response) => response.arrayBuffer())
      .then((buffer) => context.decodeAudioData(buffer.slice(0)))
      .then((audio) => {
        if (cancelled) return;
        const channel = audio.getChannelData(0);
        setQuality(analyzeVoiceSamples(channel, audio.sampleRate, {
          minSeconds: TRAINING_MIN_SECONDS,
          maxSeconds: TRAINING_MAX_SECONDS,
        }));
        setQualityFile(target);
      })
      .catch(() => {
        if (cancelled) return;
        setQuality(null);
        setQualityFile(target);
      })
      .finally(() => {
        URL.revokeObjectURL(url);
        void context.close();
      });
    return () => {
      cancelled = true;
    };
  }, [file]);

  useEffect(() => {
    if (!recording || paused) return;
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [paused, recording]);

  const stopMeter = () => {
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void contextRef.current?.close();
    contextRef.current = null;
  };

  const openStream = async () => {
    const audio = deviceId ? { deviceId: { exact: deviceId } } : true;
    const stream = await navigator.mediaDevices.getUserMedia({ audio });
    const listed = await navigator.mediaDevices.enumerateDevices();
    setDevices(listed.filter((device) => device.kind === "audioinput"));
    return stream;
  };

  const watch = (stream: MediaStream) => {
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    context.createMediaStreamSource(stream).connect(analyser);
    contextRef.current = context;
    const samples = new Uint8Array(analyser.fftSize);
    const tick = () => {
      analyser.getByteTimeDomainData(samples);
      let next = 0;
      for (const value of samples) next = Math.max(next, Math.abs(value - 128) / 128);
      setPeak(next);
      setClipped(next >= 0.98);
      rafRef.current = requestAnimationFrame(tick);
    };
    tick();
  };

  const checkMicrophone = async () => {
    setError("");
    setClipped(false);
    try {
      stopMeter();
      const stream = await openStream();
      streamRef.current = stream;
      watch(stream);
      setChecking(true);
    } catch {
      setError("De microfoon is niet beschikbaar. Controleer de toestemming of kies een andere ingang.");
    }
  };

  const stopCheck = () => {
    stopMeter();
    setChecking(false);
    setPeak(0);
  };

  const adopt = (next: File | null) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(next);
    setPreviewUrl(next ? URL.createObjectURL(next) : null);
    setSavedAt(null);
    setRestored(false);
  };

  const startRecording = async () => {
    setError("");
    setClipped(false);
    setElapsed(0);
    setPaused(false);
    stopCheck();
    try {
      const stream = await openStream();
      streamRef.current = stream;
      watch(stream);
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const mime = recorder.mimeType || "audio/webm";
        stopMeter();
        adopt(new File(chunksRef.current, "sergio-nederlands.webm", { type: mime }));
        setRecording(false);
        setPaused(false);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError("Opnemen lukte niet. Controleer de microfoon of upload een bestand.");
    }
  };

  const pauseRecording = () => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    if (recorder.state === "recording" && typeof recorder.pause === "function") {
      recorder.pause();
      setPaused(true);
      return;
    }
    if (recorder.state === "paused" && typeof recorder.resume === "function") {
      recorder.resume();
      setPaused(false);
    }
  };

  const saveDraft = async () => {
    if (!file) return;
    setError("");
    try {
      const bytes = await file.arrayBuffer();
      const savedAtNow = new Date().toISOString();
      await saveComedyVoiceDraft({
        profileId: SERGIO_DUTCH_PROFILE_ID,
        name: PROFILE_NAME,
        language: "nl",
        accent: ACCENT,
        consent,
        savedAt: savedAtNow,
        mime: file.type || "audio/webm",
        bytes,
      });
      setSavedAt(savedAtNow);
    } catch {
      setError("Opslaan in deze browser lukte niet.");
    }
  };

  const deleteDraft = async () => {
    setError("");
    try {
      await deleteComedyVoiceDraft(SERGIO_DUTCH_PROFILE_ID);
      adopt(null);
      setConsent(false);
      setSavedAt(null);
    } catch {
      setError("Verwijderen lukte niet.");
    }
  };

  const level = checking || recording ? (clipped ? "hard" : peak < 0.08 ? "zacht" : "bruikbaar") : "";

  const downloadOriginal = () => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name || "sergio-nederlands-origineel";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-4 rounded-xl border border-violet-200 bg-white p-4 text-sm">
      <div className="rounded-xl border border-sky-100 bg-sky-50 p-4">
        <h2 className="font-semibold text-sky-950">Sergio Nederlands</h2>
        <p className="mt-1 text-sky-900">{ACCENT}</p>
        <p className="mt-2 text-sky-900">
          Eén profiel voor deze comedy. Het Surinaamse accent komt later en krijgt dan een eigen opname. Die opname wordt niet met deze gemengd.
        </p>
        <p className="mt-2 text-sky-900">
          ElevenLabs adviseert 1 tot 2 minuten schone audio, en niet meer dan 3 minuten. Dit script duurt ongeveer {estimateTrainingSeconds(SERGIO_DUTCH_TRAINING_SCRIPT)} seconden. Natuurlijke pauzes, je accent en harde klemtonen blijven staan.
        </p>
        <p className="mt-2 text-sky-900">Rustige kamer. Geen muziek. Geen echo. Spreek zoals je de comedy wilt laten klinken: droog, informeel, met af en toe een glimlach in de stem.</p>
      </div>

      <div className="whitespace-pre-wrap rounded-lg border border-violet-100 bg-violet-50 p-3 leading-relaxed text-violet-950">
        {SERGIO_DUTCH_TRAINING_SCRIPT}
      </div>

      <label className="block text-xs font-medium">
        Microfoon
        <select
          value={deviceId}
          disabled={recording || checking}
          onChange={(event) => setDeviceId(event.target.value)}
          className="mt-1 w-full rounded-lg border border-violet-200 px-3 py-2 text-sm"
        >
          <option value="">Standaardmicrofoon</option>
          {devices.map((device) => (
            <option key={device.deviceId} value={device.deviceId}>
              {device.label || "Microfoon"}
            </option>
          ))}
        </select>
      </label>

      <div className="flex flex-wrap gap-2">
        {!checking ?
          <button type="button" onClick={() => void checkMicrophone()} disabled={recording} className="rounded-full border border-violet-300 px-4 py-2 text-xs font-semibold">Microfoon controleren</button>
        : <button type="button" onClick={stopCheck} className="rounded-full border border-violet-300 px-4 py-2 text-xs font-semibold">Controle stoppen</button>}
        {!recording ?
          <button type="button" onClick={() => void startRecording()} className="rounded-full border border-violet-300 px-4 py-2 text-xs font-semibold">
            {file ? "Opnieuw opnemen" : "Opnemen"}
          </button>
        : <>
          <button type="button" onClick={pauseRecording} className="rounded-full border border-violet-300 px-4 py-2 text-xs font-semibold">{paused ? "Hervatten" : "Pauzeren"}</button>
          <button type="button" onClick={() => recorderRef.current?.stop()} className="rounded-full border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-900">Stoppen</button>
        </>}
        <label className="cursor-pointer rounded-full border border-violet-300 px-4 py-2 text-xs font-semibold">
          Audiobestand kiezen
          <input
            ref={fileRef}
            type="file"
            accept=".mp3,.wav,.m4a,.aac,.ogg,.webm,audio/*"
            disabled={recording}
            className="hidden"
            onChange={(event) => adopt(event.target.files?.[0] ?? null)}
          />
        </label>
      </div>

      {checking || recording ?
        <div>
          <p>Duur {formatCloneDurationLabel(elapsed)}. Niveau {level}.</p>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-zinc-100">
            <div className={`h-full ${clipped ? "bg-red-600" : "bg-emerald-600"}`} style={{ width: `${Math.min(100, Math.round(peak * 100))}%` }} />
          </div>
        </div>
      : null}

      {previewUrl ?
        <div className="space-y-2">
          <p className="font-semibold">Terugluisteren</p>
          <audio controls src={previewUrl} className="w-full" />
          {file && qualityFile === file && quality ?
            <ul className="space-y-1 text-xs">
              <li>Duur {formatCloneDurationLabel(quality.durationSeconds)}. Gebruikelijk {TRAINING_MIN_SECONDS}–{TRAINING_MAX_SECONDS} seconden.{quality.durationOutsideRecommendation && quality.ready ? " Buiten die band, en toch bewaarbaar." : ""}</li>
              <li>Digitale oversturing: {quality.clipped ? "ja, lang vlak" : "nee"}.</li>
              <li>Harde pieken: {quality.hot ? "ja. Dat kan een plofklank, een klemtoon of een expressieve uithaal zijn." : "nee"}.</li>
              <li>Samples op vol niveau: {quality.clippedSamplePercent.toFixed(3)} procent. Vlakke duur {quality.distortionSeconds.toFixed(3)} seconden.</li>
              <li>Te zacht: {quality.unusableLevel ? "bijna stil" : quality.tooQuiet ? "aan de zachte kant" : "nee"}.</li>
              <li>Langste stilte {quality.longestSilenceSeconds.toFixed(1)} seconden. {quality.longSilence ? "Een pauze. Die blijft staan." : "Kort."}</li>
              <li>Achtergrondgeluid: {quality.severeNoise ? "dekt de stem" : quality.noiseMeasured ? (quality.backgroundNoise ? "hoorbaar in de stille stukken" : "laag in de stille stukken") : "geen stil stuk om te meten"}.</li>
              <li>Bewaren: {quality.ready ? "ja. Waarschuwingen blokkeren niet." : "nee. Er is een ernstig probleem of de lengte valt buiten 10 seconden tot 5 minuten."}</li>
            </ul>
          : <p className="text-xs">De kwaliteitscontrole leest het bestand nog.</p>}
        </div>
      : null}

      <label className="flex items-start gap-2 text-xs">
        <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-0.5" />
        <span>Dit is mijn eigen stem. Ik bewaar hem lokaal. Er gaat nog niets naar ElevenLabs.</span>
      </label>

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!file} onClick={() => void saveDraft()} className="rounded-full bg-violet-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">Bewust opslaan</button>
        <button type="button" disabled={!file} onClick={downloadOriginal} className="rounded-full border border-violet-300 px-4 py-2 text-xs font-semibold disabled:opacity-50">Origineel downloaden</button>
        <button type="button" onClick={() => void deleteDraft()} className="rounded-full border border-red-300 px-4 py-2 text-xs font-semibold text-red-900">Concept verwijderen</button>
      </div>
      {savedAt ? <p className="text-xs">Bewaard in deze browser op {savedAt}. Vernieuwen haalt dit concept terug. Het blijft privé.</p> : null}
      {restored ? <p className="text-xs">Dit concept stond al in deze browser.</p> : null}
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
        Geen automatische verzending. Stemklonen vraagt een aparte toestemming. De klantprijs van 250 HC wordt nu niet afgeschreven.
      </p>
    </section>
  );
}
