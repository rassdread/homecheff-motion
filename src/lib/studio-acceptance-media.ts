import path from "node:path";

const PHASE_4F_MEDIA: Record<string, string> = {
  "f4a-original-still.png": "phase4f4a/original-cheff-still.png",
  "f4a-closed-still.png": "phase4f4a/local-closed-mouth-still.png",
  "f4a-original.mp4": "phase4f4a/original-cheff.mp4",
  "f4a-closed.mp4": "phase4f4a/local-closed-mouth.mp4",
  "f4a-compare.mp4": "phase4f4a/side-by-side.mp4",
  "f4a-slow.mp4": "phase4f4a/slow-motion.mp4",
  "f4a-jaw.mp4": "phase4f4a/jaw-movement.mp4",
  "f4a-speech.mp4": "phase4f4a/jaw-follow-speech.mp4",
  "f4b-closed-still.png": "phase4f4b/closed-still.png",
  "f4b-closed.mp4": "phase4f4b/closed.mp4",
  "f4b-jaw.mp4": "phase4f4b/jaw.mp4",
  "f4b-speech.mp4": "phase4f4b/speech.mp4",
  "f4b-compare.mp4": "phase4f4b/compare.mp4",
  "f4b-slow.mp4": "phase4f4b/slow.mp4",
  "f4b-shapes.png": "phase4f4b/shapes.png",
  "f4b-cheeks.mp4": "phase4f4b/cheeks.mp4",
  "f4g-rasta-reference.mp4": "phase4f4g/rasta-reference.mp4",
  "f4g-cheff-reference.mp4": "phase4f4g/cheff-reference.mp4",
  "f4g-rasta-sheet.png": "phase4f4g/rasta-sheet.png",
  "f4g-cheff-sheet.png": "phase4f4g/cheff-sheet.png",
  "f4g-rasta-local.mp4": "phase4f4g/rasta-local.mp4",
  "f4g-cheff-local.mp4": "phase4f4g/cheff-local.mp4",
  "f4g-rasta-compare.mp4": "phase4f4g/rasta-compare.mp4",
  "f4g-cheff-compare.mp4": "phase4f4g/cheff-compare.mp4",
  "f4g-cheff-other.mp4": "phase4f4g/cheff-other.mp4",
  "f4g-intro-a.mp4": "phase4f4g/intro-a.mp4",
};

/** Filenames recovered for the local comedy acceptance copy. No remote addresses. */
export const ACCEPTANCE_MEDIA_TYPES: Record<string, string> = {
  "montage-v2.mp4": "video/mp4",
  "montage-v3.mp4": "video/mp4",
  "opening-compare.mp4": "video/mp4",
  "nl-v1.mp4": "video/mp4",
  "continuity.mp4": "video/mp4",
  "voice-025.mp4": "video/mp4",
  "voice-050.mp4": "video/mp4",
  "clean.mp4": "video/mp4",
  "clean-v2.mp4": "video/mp4",
  "cheff-isolate.mp4": "video/mp4",
  "dialogue-proof.mp4": "video/mp4",
  "slice-rasta.mp4": "video/mp4",
  "slice-cheff.mp4": "video/mp4",
  "motion.mp4": "video/mp4",
  "pronunciation.mp3": "audio/mpeg",
  "sfx-garden.mp3": "audio/mpeg",
  "sfx-rustle.mp3": "audio/mpeg",
  "f4a-original-still.png": "image/png",
  "f4a-closed-still.png": "image/png",
  "f4a-original.mp4": "video/mp4",
  "f4a-closed.mp4": "video/mp4",
  "f4a-compare.mp4": "video/mp4",
  "f4a-slow.mp4": "video/mp4",
  "f4a-jaw.mp4": "video/mp4",
  "f4a-speech.mp4": "video/mp4",
  "f4b-closed-still.png": "image/png",
  "f4b-closed.mp4": "video/mp4",
  "f4b-jaw.mp4": "video/mp4",
  "f4b-speech.mp4": "video/mp4",
  "f4b-compare.mp4": "video/mp4",
  "f4b-slow.mp4": "video/mp4",
  "f4b-shapes.png": "image/png",
  "f4b-cheeks.mp4": "video/mp4",
  "f4g-rasta-reference.mp4": "video/mp4",
  "f4g-cheff-reference.mp4": "video/mp4",
  "f4g-rasta-sheet.png": "image/png",
  "f4g-cheff-sheet.png": "image/png",
  "f4g-rasta-local.mp4": "video/mp4",
  "f4g-cheff-local.mp4": "video/mp4",
  "f4g-rasta-compare.mp4": "video/mp4",
  "f4g-cheff-compare.mp4": "video/mp4",
  "f4g-cheff-other.mp4": "video/mp4",
  "f4g-intro-a.mp4": "video/mp4",
};

export function resolveAcceptanceMedia(dir: string, name: string): { file: string; mime: string } | null {
  const mime = ACCEPTANCE_MEDIA_TYPES[name];
  const relative = PHASE_4F_MEDIA[name] ?? name;
  if (!mime || !dir || !path.isAbsolute(dir) || relative.includes("..")) return null;
  const root = path.resolve(dir);
  const file = path.resolve(root, relative);
  if (file !== path.join(root, relative)) return null;
  return { file, mime };
}
