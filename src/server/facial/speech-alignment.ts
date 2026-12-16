/**
 * The stored Rhubarb run used phonetic mode, the spoken line, and extended shapes GHX.
 * This file records that configuration and accepts editor times.
 * It does not invent a timestamp for a sound the recognizer missed.
 */

import type { RhubarbCue } from "@/server/facial/viseme-timeline";
import { isRhubarbShape, type RhubarbShape } from "@/server/facial/rhubarb-shapes";

export const CHEFF_RHUBARB_RUN = {
  version: "1.14.0",
  recognizer: "phonetic",
  acousticModel: "cmusphinx-en-us",
  extendedShapes: "GHX",
  dialogFile: "GROWN, mon ami. Niet blown!",
  subtitleText: "GROWN, mon ami. Niet blowen!",
  command: "rhubarb -r phonetic -f json --extendedShapes GHX -d dialog.txt",
} as const;

export type EditorCue = {
  start: number;
  end: number;
  value: RhubarbShape;
  source: "editor";
};

export type AlignmentGap = {
  code: "missing-closure" | "unexpected-closure" | "short-rest";
  word: string;
  window: [number, number] | null;
  time: "unknown";
};

/** Expected closures from the spoken text. Windows are the recognizer spans, not new phoneme times. */
export function spokenAlignmentGaps(cues: RhubarbCue[]): AlignmentGap[] {
  const ami = cues.find((cue) => cue.start === 0.65 && cue.value === "B");
  const niet = cues.find((cue) => cue.start === 1.72 && cue.value === "A");
  const rest = cues.at(-1);
  const gaps: AlignmentGap[] = [];
  if (ami) {
    gaps.push({
      code: "missing-closure",
      word: "ami",
      window: [ami.start, ami.end],
      time: "unknown",
    });
  }
  if (niet) {
    gaps.push({
      code: "unexpected-closure",
      word: "Niet",
      window: [niet.start, niet.end],
      time: "unknown",
    });
  }
  if (rest && rest.value === "X" && rest.end - rest.start < 0.05) {
    gaps.push({ code: "short-rest", word: "blown", window: [rest.start, rest.end], time: "unknown" });
  }
  return gaps;
}

/** Editor times replace the recognizer only where the editor supplied them. */
export function applyEditorCues(cues: RhubarbCue[], edits: EditorCue[]): RhubarbCue[] {
  const kept = cues.filter((cue) => !edits.some((edit) => edit.start < cue.end && edit.end > cue.start));
  const next = [
    ...kept,
    ...edits.map((edit) => ({ start: edit.start, end: edit.end, value: edit.value })),
  ];
  next.sort((a, b) => a.start - b.start);
  return next;
}

export function editorCue(start: number, end: number, value: string): EditorCue {
  if (!isRhubarbShape(value)) throw new Error(`Unknown shape ${value}`);
  if (!(end > start)) throw new Error("Editor cue must advance");
  return { start, end, value, source: "editor" };
}
