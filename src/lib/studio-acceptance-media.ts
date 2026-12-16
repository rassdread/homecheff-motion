import path from "node:path";

/** Filenames recovered for the local comedy acceptance copy. No remote addresses. */
export const ACCEPTANCE_MEDIA_TYPES: Record<string, string> = {
  "montage-v2.mp4": "video/mp4",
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
};

export function resolveAcceptanceMedia(dir: string, name: string): { file: string; mime: string } | null {
  const mime = ACCEPTANCE_MEDIA_TYPES[name];
  if (!mime || !dir || !path.isAbsolute(dir)) return null;
  const root = path.resolve(dir);
  const file = path.resolve(root, name);
  if (file !== path.join(root, name)) return null;
  return { file, mime };
}
