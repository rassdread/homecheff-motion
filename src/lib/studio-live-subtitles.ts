/**
 * Speech-timed subtitles for live Studio productions.
 * Cue length follows the spoken take, not the whole shot.
 */

import { normalizeHomeCheffSpelling } from "@/lib/studio-brand-spelling";
import { speechTurnWindows } from "@/lib/studio-live-speech-turns";

export type LiveSubtitleShot = {
  id: string;
  seconds: number;
  speaker: string | null;
  speech: string | null;
  subtitle: string | null;
  speechSeconds?: number | null;
  offScreen?: boolean;
  speechTurns?: Array<{ speaker: string; speech: string; subtitle?: string | null }> | null;
  speechTurnSeconds?: number[] | null;
};

export type LiveSubtitleCue = {
  start: number;
  end: number;
  text: string;
};

const MAX_LINE = 34;

export function wrapSubtitleLines(text: string, maxLine = MAX_LINE): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (clean.length <= maxLine) return clean;
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxLine) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    current = word;
    if (lines.length === 1 && current.length > maxLine) break;
  }
  if (current) lines.push(current);
  return lines.slice(0, 2).join("\n");
}

export function splitCommercialSubtitle(text: string): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const sentences = clean.split(/(?<=[.?!:])\s+/).map((part) => part.trim()).filter(Boolean);
  const parts = (sentences.length > 1 ? sentences : [clean]).flatMap((part) => splitLongSubtitlePart(part));
  return parts.length ? parts : [clean];
}

function splitLongSubtitlePart(part: string, maxChars = 68): string[] {
  if (part.length <= maxChars) return [part];
  const words = part.split(" ");
  const chunks: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars) {
      current = next;
      continue;
    }
    if (current) chunks.push(current);
    current = word;
  }
  if (current) chunks.push(current);
  return chunks;
}

function stamp(seconds: number): string {
  const totalMs = Math.round(Math.max(0, seconds) * 1000);
  const whole = Math.floor(totalMs / 1000);
  const ms = totalMs % 1000;
  const h = String(Math.floor(whole / 3600)).padStart(2, "0");
  const m = String(Math.floor((whole % 3600) / 60)).padStart(2, "0");
  const s = String(whole % 60).padStart(2, "0");
  return `${h}:${m}:${s},${String(ms).padStart(3, "0")}`;
}

export function planLiveSubtitleCues(shots: LiveSubtitleShot[]): LiveSubtitleCue[] {
  const cues: LiveSubtitleCue[] = [];
  let cursor = 0;
  for (const shot of shots) {
    const turns = (shot.speechTurns ?? []).filter((turn) => turn.speaker && (turn.subtitle || turn.speech));
    if (turns.length > 1) {
      const measured = shot.speechTurnSeconds?.length === turns.length
        ? shot.speechTurnSeconds
        : turns.map(() => Math.max(0.7, (shot.speechSeconds && shot.speechSeconds > 0 ? shot.speechSeconds : shot.seconds) / turns.length));
      const windows = speechTurnWindows(measured, shot.seconds);
      turns.forEach((turn, index) => {
        const text = wrapSubtitleLines(normalizeHomeCheffSpelling((turn.subtitle || turn.speech).trim()));
        const window = windows[index];
        if (!text || !window) return;
        const start = cursor + window.start;
        const end = cursor + window.start + window.duration;
        if (end > start + 0.2) cues.push({ start, end, text });
      });
      cursor += shot.seconds;
      continue;
    }
    const spoken = normalizeHomeCheffSpelling((shot.subtitle || shot.speech || "").trim());
    const speechSeconds = shot.speechSeconds && shot.speechSeconds > 0 ? shot.speechSeconds : 0;
    if (spoken && shot.speaker && speechSeconds > 0.2) {
      const parts = shot.speaker === "Emma" || shot.offScreen ? splitCommercialSubtitle(spoken) : [spoken];
      const totalChars = parts.reduce((sum, part) => sum + part.length, 0) || 1;
      let local = 0.08;
      const overlayWindow = shot.speaker === "Emma" || shot.offScreen ? Math.max(shot.seconds, speechSeconds) : shot.seconds;
      for (const part of parts) {
        const share = Math.max(0.7, speechSeconds * (part.length / totalChars));
        const start = cursor + local;
        const end = Math.min(cursor + Math.min(overlayWindow - 0.04, local + share), cursor + speechSeconds + 0.12);
        if (end > start + 0.2) cues.push({ start, end, text: wrapSubtitleLines(part) });
        local += share;
      }
    }
    cursor += shot.seconds;
  }
  return cues;
}

export function liveSubtitleSrt(cues: LiveSubtitleCue[]): string {
  return cues.map((cue, index) => `${index + 1}\n${stamp(cue.start)} --> ${stamp(cue.end)}\n${cue.text}\n`).join("\n");
}

export function liveSubtitleVtt(cues: LiveSubtitleCue[]): string {
  const body = cues.map((cue) => `${stamp(cue.start).replace(",", ".")} --> ${stamp(cue.end).replace(",", ".")}\n${cue.text}`).join("\n\n");
  return `WEBVTT\n\n${body}\n`;
}

export function liveSubtitleAss(cues: LiveSubtitleCue[], width = 1080, height = 1920, scale = 1, raisedWindows: Array<{ start: number; end: number }> = []): string {
  const events = cues.map((cue) => {
    const text = cue.text.replace(/\n/g, "\\N");
    const raised = raisedWindows.some((window) => cue.start < window.end && cue.end > window.start);
    return `Dialogue: 0,${assTime(cue.start)},${assTime(cue.end)},${raised ? "Raised" : "Default"},,0,0,0,,${text}`;
  });
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,${Math.round(46 * Math.max(0.8, Math.min(1.4, scale)))},&H00FFFFFF,&H000000FF,&H001A1A1A,&HCC1C1C1C,-1,0,0,0,100,100,0,0,3,14,0,2,88,88,310,1
Style: Raised,Arial,${Math.round(46 * Math.max(0.8, Math.min(1.4, scale)))},&H00FFFFFF,&H000000FF,&H001A1A1A,&HCC1C1C1C,-1,0,0,0,100,100,0,0,3,14,0,2,88,88,620,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events.join("\n")}
`;
}

function assTime(seconds: number): string {
  const totalCs = Math.round(Math.max(0, seconds) * 100);
  const whole = Math.floor(totalCs / 100);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = Math.floor(whole % 60);
  const cs = totalCs % 100;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

export function cueAtTime(cues: LiveSubtitleCue[], time: number): LiveSubtitleCue | null {
  return cues.find((cue) => time >= cue.start && time < cue.end) ?? null;
}
