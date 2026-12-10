/** A library preview the browser can play without an API key. */
export function isDirectlyPlayablePreviewUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.hostname === "storage.googleapis.com";
  } catch {
    return false;
  }
}

/** ElevenLabs hosts this preview behind the account key. */
export function isElevenLabsPreviewApiUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname === "api.elevenlabs.io" || parsed.hostname.endsWith(".elevenlabs.io"))
    );
  } catch {
    return false;
  }
}
