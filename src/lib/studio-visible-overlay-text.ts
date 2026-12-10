/**
 * Production instructions, camera notes, mood labels and scene metadata
 * are not viewer-facing copy. Only text that fails these checks may be burned in.
 */

const INTERNAL_LINE =
  /^\s*action\s*:|\b\d{1,2}\s*:\s*\d{1,2}\b|\b(?:maak een|filmische|promotievideo|rond af|storyboard|style dna|wide shot|close-?up|camera movement|camera pan)\b|\b(?:warm and uplifting|proud and confident|energetic and exciting|focused and purposeful|curious and inviting|clear and serious|celebratory and joyful|warm and welcoming)\b/i;

export function isInternalProductionText(value: string): boolean {
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return false;
  if (/^\[[^\]]+\]$/.test(text)) return true;
  return INTERNAL_LINE.test(text);
}

export function viewerFacingOverlayText(value: string): string {
  const text = value.replace(/\s+/g, " ").trim();
  return text && !isInternalProductionText(text) ? text : "";
}

export function viewerFacingLines(values: string[]): string[] {
  return values.map((value) => viewerFacingOverlayText(value)).filter((value) => value.length > 0);
}
