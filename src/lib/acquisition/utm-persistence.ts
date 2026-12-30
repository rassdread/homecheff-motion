/**
 * First-party Studio acquisition UTMs persist after optional cookie consent.
 * Survives landing → login/register → checkout via sessionStorage + host cookie.
 * Keep SEPARATE from hc_studio_aff_ref (affiliate).
 */

import { marketingLanguagePaths } from "@/lib/seo/marketing-locales";

export const STUDIO_UTM_COOKIE = "hc_studio_utm_v1";
export const STUDIO_UTM_STORAGE_KEY = "hc_studio_utm_v1";
export const STUDIO_UTM_TTL_DAYS = 30;

/** Stripe metadata value max is 500; keep attribution fields shorter. */
const STRIPE_META_MAX = 120;

export type StudioUtmCapture = {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  utm_id?: string;
  adset_id?: string;
  ad_id?: string;
  landing_path?: string;
  landing_locale?: "nl" | "en";
  captured_at: string;
};

const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
] as const;

const AD_ID_KEYS = ["utm_id", "adset_id", "ad_id"] as const;
const QUERY_KEYS = [...UTM_KEYS, ...AD_ID_KEYS] as const;

function scrubAdId(value: unknown): string | undefined {
  return typeof value === "string" && /^\d{1,32}$/.test(value) ? value : undefined;
}

export function studioCampaignLandingPath(value: unknown): string | undefined {
  return typeof value === "string" && marketingLanguagePaths(value) ? value : undefined;
}

function cookieSecure(): boolean {
  return typeof window !== "undefined" && window.location.protocol === "https:";
}

export function scrubUtmValue(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const t = value.trim().slice(0, 120);
  if (!t) return undefined;
  if (/[<>\"'`\\]/.test(t)) return undefined;
  return t;
}

export function readUtmFromSearchParams(
  params: URLSearchParams,
  landingPath?: string,
  landingLocale?: "nl" | "en",
): StudioUtmCapture | null {
  const out: StudioUtmCapture = { captured_at: new Date().toISOString() };
  let hit = false;
  for (const key of UTM_KEYS) {
    const v = scrubUtmValue(params.get(key));
    if (v) {
      out[key] = v;
      hit = true;
    }
  }
  for (const key of AD_ID_KEYS) {
    const id = scrubAdId(params.get(key));
    if (id) {
      out[key] = id;
      hit = true;
    }
  }
  if (!hit) return null;
  const path = studioCampaignLandingPath(landingPath);
  if (path) {
    out.landing_path = path;
    if (landingLocale) out.landing_locale = landingLocale;
  }
  return out;
}

export function persistStudioUtm(capture: StudioUtmCapture): void {
  if (typeof window === "undefined") return;
  try {
    const json = JSON.stringify(capture);
    window.sessionStorage.setItem(STUDIO_UTM_STORAGE_KEY, json);
    const maxAge = STUDIO_UTM_TTL_DAYS * 24 * 60 * 60;
    document.cookie = `${STUDIO_UTM_COOKIE}=${encodeURIComponent(json)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${
      cookieSecure() ? "; Secure" : ""
    }`;
  } catch {
    /* ignore */
  }
}

export function clearPersistedStudioUtm(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(STUDIO_UTM_STORAGE_KEY);
  } catch {
    // A blocked session store does not prevent clearing the cookie.
  }
  try {
    document.cookie = `${STUDIO_UTM_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${cookieSecure() ? "; Secure" : ""}`;
  } catch {
    // The browser may block writes to cookies as well.
  }
}

export function parseStudioUtmCookieValue(raw: string | null | undefined): StudioUtmCapture | null {
  if (!raw) return null;
  // Next's cookies() may already have decoded the value. Parse JSON first to
  // avoid decoding percent escapes inside campaign names a second time.
  let parsed: unknown;
  try { parsed = JSON.parse(raw); }
  catch { try { parsed = JSON.parse(decodeURIComponent(raw)); } catch { return null; } }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  if (typeof record.captured_at !== "string") return null;
  const timestamp = Date.parse(record.captured_at);
  const now = Date.now();
  if (!Number.isFinite(timestamp) || timestamp > now + 60_000
    || now - timestamp > STUDIO_UTM_TTL_DAYS * 86_400_000) return null;
  const result: StudioUtmCapture = { captured_at: new Date(timestamp).toISOString() };
  for (const key of UTM_KEYS) {
    const value = record[key];
    const clean = typeof value === "string" ? scrubUtmValue(value) : undefined;
    if (clean) result[key] = clean;
  }
  for (const key of AD_ID_KEYS) {
    const clean = scrubAdId(record[key]);
    if (clean) result[key] = clean;
  }
  const path = studioCampaignLandingPath(record.landing_path);
  if (path) {
    result.landing_path = path;
    if (record.landing_locale === "nl" || record.landing_locale === "en") {
      result.landing_locale = record.landing_locale;
    }
  }
  return result;
}

export function readPersistedStudioUtm(): StudioUtmCapture | null {
  if (typeof window === "undefined") return null;
  try {
    const fromSession = window.sessionStorage.getItem(STUDIO_UTM_STORAGE_KEY);
    if (fromSession) {
      const capture = parseStudioUtmCookieValue(fromSession);
      if (capture) return capture;
    }
  } catch {
    /* fall through */
  }
  try {
    const raw = document.cookie
      .split(";")
      .map((p) => p.trim())
      .find((p) => p.startsWith(`${STUDIO_UTM_COOKIE}=`))
      ?.slice(STUDIO_UTM_COOKIE.length + 1);
    if (!raw) return null;
    return parseStudioUtmCookieValue(raw);
  } catch {
    return null;
  }
}

/** First-touch: only overwrite when no prior capture exists. */
export function captureStudioUtmFirstTouch(
  params: URLSearchParams,
  landingPath: string,
  landingLocale?: "nl" | "en",
): StudioUtmCapture | null {
  if (!studioCampaignLandingPath(landingPath)) return null;
  const existing = readPersistedStudioUtm();
  if (hasStudioUtmSignal(existing)) return existing;
  const next = readUtmFromSearchParams(params, landingPath, landingLocale);
  if (!hasStudioUtmSignal(next) || !next) return existing;
  persistStudioUtm(next);
  return next;
}

export function utmQueryString(capture: StudioUtmCapture | null): string {
  if (!capture) return "";
  const sp = new URLSearchParams();
  for (const key of QUERY_KEYS) {
    const v = capture[key];
    if (v) sp.set(key, v);
  }
  return sp.toString();
}

/** Append first-touch UTMs to same-origin auth/product hrefs. */
export function withStudioUtm(href: string): string {
  if (typeof window === "undefined") return href;
  if (!href.startsWith("/")) return href;
  const capture = readPersistedStudioUtm();
  const qs = utmQueryString(capture);
  if (!qs) return href;
  const u = new URL(href, window.location.origin);
  for (const key of QUERY_KEYS) {
    if (!u.searchParams.has(key) && capture?.[key]) {
      u.searchParams.set(key, capture[key]!);
    }
  }
  return `${u.pathname}${u.search}${u.hash}`;
}

function truncateMeta(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const t = value.trim().slice(0, STRIPE_META_MAX);
  return t || undefined;
}

/** Flatten capture into Stripe Checkout session metadata keys (omit empties). */
export function studioUtmToStripeMetadata(
  capture: StudioUtmCapture | null | undefined,
): Record<string, string> {
  if (!capture) return {};
  const out: Record<string, string> = {};
  for (const key of UTM_KEYS) {
    const v = truncateMeta(capture[key]);
    if (v) out[key] = v;
  }
  const landing = truncateMeta(capture.landing_path);
  if (landing) out.landing_path = landing;
  const at = truncateMeta(capture.captured_at);
  if (at) out.first_touch_at = at;
  return out;
}

export function hasStudioUtmSignal(capture: StudioUtmCapture | null | undefined): boolean {
  return Boolean(capture?.utm_source || capture?.utm_campaign || capture?.utm_id);
}
