export type TikTokMediaOrigin = "server" | "device";

export function tiktokTransferMethod(origin: TikTokMediaOrigin): "PULL_FROM_URL" | "FILE_UPLOAD" {
  return origin === "device" ? "FILE_UPLOAD" : "PULL_FROM_URL";
}

export function isPublicHttpsMediaUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.hostname === "studio.homecheff.eu" && !parsed.search.includes("redirect");
  } catch {
    return false;
  }
}
