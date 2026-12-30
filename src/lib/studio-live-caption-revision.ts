import { wrapSubtitleLines, type LiveSubtitleCue } from "@/lib/studio-live-subtitles";

export type LiveCaptionEdit = { scale: number } | { from: string; to: string };
const QUOTED_CORRECTION = /^(?:vervang|wijzig|corrigeer)\s+(?:alleen\s+)?(?:in\s+)?(?:de\s+)?ondertiteling\s+[“"‘']([^“”"‘’']+)[”"’']\s+(?:door|naar)\s+[“"‘']([^“”"‘’']+)[”"’'][.!]?$/iu;

export function liveCaptionRenderArgs(source: string, overlay: string, output: string): string[] {
  // A nonzero start timestamp must not be rounded to a frame boundary or filled with duplicate pictures.
  return ["-nostdin", "-y", "-threads", "2", "-i", source, "-vf", `ass=${overlay}`,
    "-c:v", "libx264", "-threads", "2", "-preset", "veryfast", "-crf", "18",
    "-fps_mode", "passthrough", "-enc_time_base:v", "1/90000", "-c:a", "copy", "-movflags", "+faststart", output];
}

export function parseLiveCaptionEdit(instruction: string): LiveCaptionEdit | null {
  const text = instruction.trim();
  const correction = QUOTED_CORRECTION.exec(text);
  if (correction) return { from: correction[1]!.trim(), to: correction[2]!.trim() };
  if (/^(?:maak|zet)\s+(?:alleen\s+)?(?:de\s+)?ondertitels?(?:ing)?\s+(?:iets\s+)?(groter|kleiner)[.!]?$/i.test(text)) {
    return { scale: /groter/i.test(text) ? 1.12 : 0.9 };
  }
  return null;
}

function seconds(timestamp: string): number {
  const [h,m,s,ms] = timestamp.split(/[:,]/).map(Number) as [number,number,number,number];
  return h*3600 + m*60 + s + ms/1000;
}

export function existingCaptionCues(srt: string, duration: number): LiveSubtitleCue[] {
  if (!srt.trim() || !Number.isFinite(duration) || duration <= 0) throw new Error("CAPTIONS_SOURCE_MISSING");
  return srt.trim().split(/\r?\n\s*\r?\n/).map((chunk) => {
    const [index, time, ...lines] = chunk.split(/\r?\n/);
    const pair = time?.match(/^(\d{2}:[0-5]\d:[0-5]\d,\d{3}) --> (\d{2}:[0-5]\d:[0-5]\d,\d{3})$/);
    if (!pair || !/^\d+$/.test(index ?? "") || !lines.length) throw new Error("CAPTIONS_INVALID_SOURCE");
    const start = seconds(pair[1]!), end = seconds(pair[2]!);
    const text = lines.join("\n").trim();
    if (!text || end <= start || end > duration + 0.05 || /[{}\\]/.test(text)) throw new Error("CAPTIONS_INVALID_SOURCE");
    return { start, end, text };
  });
}

export function applyCaptionCorrection(cues: LiveSubtitleCue[], edit: Extract<LiveCaptionEdit, { from: string }>): LiveSubtitleCue[] | null {
  if (!edit.from || !edit.to || edit.from === edit.to || /[{}\\\r\n]/.test(edit.to)) return null;
  const matches = cues.map((cue) => cue.text.replace(/\s+/g," ").split(edit.from).length - 1);
  if (matches.reduce((n,count)=>n+count,0) !== 1) return null;
  return cues.map((cue,i) => {
    if (!matches[i]) return cue;
    const replacement = cue.text.replace(/\s+/g," ").replace(edit.from, () => edit.to);
    const wrapped = wrapSubtitleLines(replacement);
    if (wrapped.replace(/\n/g," ") !== replacement) throw new Error("CAPTION_TEXT_TOO_LONG");
    return { ...cue, text: wrapped };
  });
}
