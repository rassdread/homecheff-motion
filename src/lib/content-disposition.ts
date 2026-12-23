/** RFC 6266 Content-Disposition with ASCII fallback and UTF-8 filename*. */

const FALLBACK_NAME = "bestand";

function stripUnsafe(value: string): string {
  return value
    .normalize("NFC")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/[\r\n]/g, "")
    .replace(/[\\/]/g, "-")
    .replace(/[<>:"|?*]/g, "-")
    .trim();
}

function asciiFallback(value: string): string {
  const ascii = value
    .replace(/[^\x20-\x7E]/g, "_")
    .replace(/["\\]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return ascii || FALLBACK_NAME;
}

function encodeRfc5987(value: string): string {
  return encodeURIComponent(value)
    .replace(/['()]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/\*/g, "%2A");
}

export function safeDownloadFilename(filename: string | null | undefined): string {
  const cleaned = stripUnsafe(filename || "").slice(0, 150);
  return cleaned || FALLBACK_NAME;
}

export function contentDispositionHeader(
  disposition: "inline" | "attachment",
  filename?: string | null,
): string {
  const utf8Name = safeDownloadFilename(filename);
  const fallback = asciiFallback(utf8Name);
  return `${disposition}; filename="${fallback}"; filename*=UTF-8''${encodeRfc5987(utf8Name)}`;
}
