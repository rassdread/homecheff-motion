import { studioCampaignLandingPath } from "./utm-persistence";

export const STUDIO_META_CONSENT_COOKIE = "__Host-hc_studio_meta_consent_v1";
export const STUDIO_META_CLICK_COOKIE = "__Host-hc_studio_meta_click_v1";
export const STUDIO_META_CONSENT_EVENT = "studio-meta-consent";

export function hasStudioMetaConsent(cookieHeader: string | null): boolean {
  const choices = cookieHeader?.split(";").map((part) => part.trim())
    .filter((part) => part.startsWith(`${STUDIO_META_CONSENT_COOKIE}=`));
  return choices?.length === 1 && choices[0] === `${STUDIO_META_CONSENT_COOKIE}=granted`;
}

export function readMetaAdClick(value: string | null): string | undefined {
  return value && /^[A-Za-z0-9_-]{20,300}$/.test(value) ? value : undefined;
}

export function readStudioMetaClickCookie(cookieHeader: string | null, now = Date.now()) {
  if (!hasStudioMetaConsent(cookieHeader)) return null;
  const prefix = `${STUDIO_META_CLICK_COOKIE}=`;
  const choices = cookieHeader?.split(";").map((part) => part.trim()).filter((part) => part.startsWith(prefix));
  if (choices?.length !== 1) return null;
  return validStudioMetaClick(choices[0].slice(prefix.length), now);
}

export function validStudioMetaClick(click: string | null, now: number) {
  if (!click) return null;
  const match = /^fb\.1\.(\d{13})\.([A-Za-z0-9_-]{20,300})$/.exec(click);
  const capturedAt = Number(match?.[1]);
  return match && capturedAt <= now && now - capturedAt < 30 * 86_400_000 ? click : null;
}

export function studioMetaPage(path: unknown) {
  const publicPath = studioCampaignLandingPath(path);
  if (!publicPath) return null;
  return {
    path: publicPath,
    viewContent: ["/studio", "/pricing", "/abonnementen", "/ai-video-maken", "/make-ai-video"].includes(publicPath),
  };
}
