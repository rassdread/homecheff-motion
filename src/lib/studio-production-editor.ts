import { existingCaptionCues } from "@/lib/studio-live-caption-revision";
import { planLiveTimelineEdit } from "@/lib/studio-live-timeline-edit";
import { ownedMontageCaptionCues, restoreOwnedVersionTimeline } from "@/lib/studio-owned-montage";
import { liveSubtitleSrt, wrapSubtitleLines, type LiveSubtitleCue } from "@/lib/studio-live-subtitles";
import type { LiveProductionState } from "@/server/studio/live-montage-job";

export type EditorChange =
  | { kind: "replace" | "voice"; scene: number; source: number }
  | { kind: "move"; scene: number; before: number }
  | { kind: "trim"; scene: number; seconds: number }
  | { kind: "sfx"; scene: number }
  | { kind: "music"; change: "zachter" | "harder" | "weg" }
  | { kind: "end"; seconds: number }
  | { kind: "endText"; text: string }
  | { kind: "subtitleScale"; scale: 0.9 | 1 | 1.12 }
  | { kind: "caption"; cue: number; text: string };

export type EditorWork = { sourceVersion: number; activeVersion: number; changes: EditorChange[] };
export type EditorQuote = { hash: string; hc: number; summary: string[] };
export type EditorView = {
  projectId: string; title: string; version: number; activeVersion: number | null;
  libraryAssetId?: string;
  versions: number[]; previewUrl: string; downloadUrl: string;
  editable: "timeline" | "captions" | "view";
  scenes: {
    seconds: number; characters: string[]; variants: { character: string; looks: string[] }[]; video: string | null; image: string | null;
    transition: string | null; speaker: string | null; speech: string | null; hasVoice: boolean; hasClipAudio: boolean;
    effects: { label: string; offsetSeconds: number; durationSeconds: number; volume: number }[];
    replace: number[]; voice: number[]; trim: boolean; hadEffects: boolean;
  }[];
  captions: LiveSubtitleCue[];
  subtitleScale: number | null;
  endCard: { text: string | null; seconds: number | null; editable: boolean } | null;
  followCta: string | null;
  branding: string | null;
  music: { title: string | null; volume: number | null; editable: boolean } | null;
};

const record = (value: unknown) => value && typeof value === "object" && !Array.isArray(value)
  ? value as Record<string, unknown> : {};
const integer = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
const sceneIndex = (value: unknown): value is number => integer(value, 1, 99);
const plainText = (value: unknown, max: number) => typeof value === "string" && value.trim().length <= max &&
  !/[\u0000-\u001f\u007f{}\\]/u.test(value) ? value.trim().replace(/ +/g, " ") : null;

export function editorChangeKey(change: EditorChange) {
  return "cue" in change ? `caption:${change.cue}` : "scene" in change && change.kind !== "move"
    ? `${change.kind}:${change.scene}` : change.kind;
}

export function parseEditorWork(value: unknown): EditorWork {
  const { sourceVersion, activeVersion, changes } = record(value);
  if (!integer(sourceVersion, 1, 2_147_483_647) || !integer(activeVersion, sourceVersion, 2_147_483_647) ||
      !Array.isArray(changes) || changes.length === 0 || changes.length > 32) throw new Error("INVALID_MONTAGE_INPUT");
  const parsed = changes.map((value: unknown): EditorChange => {
    const { kind, scene, source, before, seconds, change, cue, text, scale } = record(value);
    if ((kind === "voice" || kind === "replace") && sceneIndex(scene) && sceneIndex(source) && scene !== source) return { kind, scene, source };
    if (kind === "move" && sceneIndex(scene) && sceneIndex(before) && scene !== before) return { kind, scene, before };
    if (kind === "sfx" && sceneIndex(scene)) return { kind, scene };
    if (kind === "trim" && sceneIndex(scene) && typeof seconds === "number" && Number.isFinite(seconds) &&
      seconds >= 1 / 24 && seconds <= 120) return { kind, scene, seconds: Math.round(seconds * 24) / 24 };
    if (kind === "music" && (change === "zachter" || change === "harder" || change === "weg")) return { kind, change };
    if (kind === "end" && integer(seconds, 2, 6)) return { kind, seconds };
    if (kind === "subtitleScale" && (scale === 0.9 || scale === 1 || scale === 1.12)) return { kind, scale };
    if (kind === "endText" || kind === "caption") {
      const clean = plainText(text, kind === "endText" ? 52 : 68);
      if (clean != null && kind === "endText") return { kind, text: clean };
      if (clean && kind === "caption" && integer(cue, 0, 999)) return { kind, cue, text: clean };
    }
    throw new Error("INVALID_MONTAGE_INPUT");
  });
  if (new Set(parsed.map(editorChangeKey)).size !== parsed.length) throw new Error("INVALID_MONTAGE_INPUT");
  // Indices always refer to the displayed version. Apply reordering last, and never
  // let request property or control order change the resulting job identity.
  parsed.sort((a, b) => Number(a.kind === "move") - Number(b.kind === "move") ||
    (editorChangeKey(a) < editorChangeKey(b) ? -1 : editorChangeKey(a) > editorChangeKey(b) ? 1 : 0));
  return { sourceVersion, activeVersion, changes: parsed };
}

export function editorCaptionCues(state: LiveProductionState) {
  if (state.ownedMontage) return ownedMontageCaptionCues(state.shots);
  try { return existingCaptionCues(state.srt ?? "", state.durationSeconds ?? 0); }
  catch { return []; }
}

export function applyEditorCaptionChanges(cues: readonly LiveSubtitleCue[], changes: readonly EditorChange[]) {
  let changed = false;
  const result = cues.map((cue) => ({ ...cue }));
  for (const edit of changes) {
    if (edit.kind !== "caption") continue;
    const cue = result[edit.cue];
    if (!cue) throw new Error("CAPTIONS_SOURCE_MISSING");
    const wrapped = wrapSubtitleLines(edit.text);
    if (wrapped.replace(/\n/g, " ") !== edit.text) throw new Error("CAPTION_TEXT_TOO_LONG");
    if (cue.text.replace(/\s+/g, " ") !== edit.text) {
      cue.text = wrapped;
      changed = true;
    }
  }
  return { cues: result, changed };
}

export function prepareEditorTimeline(current: LiveProductionState, version: number, settings: unknown) {
  const stored = record(settings);
  if (!current.ownedMontage || typeof stored.brandedUrl !== "string" || !stored.brandedUrl) throw new Error("TIMELINE_SOURCE_UNAVAILABLE");
  const state = restoreOwnedVersionTimeline({ ...current, brandedUrl: stored.brandedUrl, previewVersion: version,
    status: current.status }, stored.editableTimeline);
  if (!planLiveTimelineEdit(state, { kind: "remount" }).ok) throw new Error("TIMELINE_SOURCE_UNAVAILABLE");
  return state;
}

export function planEditorTimeline(source: LiveProductionState, work: EditorWork) {
  if (!source.ownedMontage) throw new Error("TIMELINE_SOURCE_UNAVAILABLE");
  let state = structuredClone(source);
  const captions = applyEditorCaptionChanges(editorCaptionCues(source), work.changes);
  if (captions.changed) {
    let index = 0;
    state.shots = state.shots.map((shot) => ({ ...shot, captionCues: (shot.captionCues ?? []).map((cue) => ({
      ...cue, text: captions.cues[index++]!.text,
    })) }));
  }
  let changed = captions.changed;
  for (const edit of work.changes) {
    if (edit.kind === "caption") continue;
    if (edit.kind === "subtitleScale") {
      if (!editorCaptionCues(source).length) throw new Error("CAPTIONS_SOURCE_MISSING");
      if ((state.styleEdit?.subtitleScale ?? 1) !== edit.scale) {
        state.styleEdit = { ...state.styleEdit, subtitleScale: edit.scale };
        changed = true;
      }
      continue;
    }
    if (edit.kind === "endText") {
      if ((state.localEndCardText ?? "") !== edit.text) {
        state.localEndCardText = edit.text || undefined;
        changed = true;
      }
      continue;
    }
    // Replacement and voice use original sources even when several scenes are edited together.
    const reference = "source" in edit ? state.shots[edit.source - 1] : undefined;
    const original = "source" in edit ? source.shots[edit.source - 1] : undefined;
    if (reference && original && "source" in edit) state.shots[edit.source - 1] = original;
    const result = planLiveTimelineEdit(state, edit);
    if (!result.ok) throw new Error("TIMELINE_SOURCE_UNAVAILABLE");
    state = result.state;
    if (reference && original && "source" in edit) state.shots[edit.source - 1] = reference;
    changed ||= result.changed;
  }
  if (!changed) throw new Error("EDITOR_NO_CHANGES");
  state.srt = liveSubtitleSrt(ownedMontageCaptionCues(state.shots));
  return state;
}

export function studioEditorUrl(projectId: string, version: number) {
  return `/studio/app/projects/${encodeURIComponent(projectId)}/edit/${version}`;
}

// Earlier versions can belong to a different project in the same family.
export function selectedProductionEditorUrl(active: string) {
  if (!active.startsWith("/api/studio/creative-production/media?")) return null;
  const query = new URLSearchParams(active.slice(active.indexOf("?") + 1));
  const projectId = query.get("projectId") ?? "";
  const version = Number(query.get("version"));
  return /^[a-zA-Z0-9_-]{1,120}$/.test(projectId) && Number.isSafeInteger(version) && version > 0 && version <= 2147483647
    ? studioEditorUrl(projectId, version) : null;
}
