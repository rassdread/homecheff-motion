import {
  hasStudioMetaConsent, readMetaAdClick, readStudioMetaClickCookie,
  STUDIO_META_CLICK_COOKIE, STUDIO_META_CONSENT_COOKIE, STUDIO_META_CONSENT_EVENT,
} from "./studio-meta-policy";
import {
  STUDIO_ACCOUNT_MARKETING_POLICY,
  type StudioMarketingChoice,
} from "./studio-account-marketing-policy";

export const STUDIO_ACCOUNT_MARKETING_ENDPOINT = "/api/acquisition/marketing-consent";

export async function saveStudioAccountMetaConsent(choice: StudioMarketingChoice, send: typeof fetch = fetch) {
  const reply = await send(STUDIO_ACCOUNT_MARKETING_ENDPOINT, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ choice, policy: STUDIO_ACCOUNT_MARKETING_POLICY }),
  });
  if (choice === "withdraw" && reply.status === 401) return false;
  if (!reply.ok) throw new Error("Account marketing consent could not be saved");
  const result = await reply.json() as { granted?: unknown };
  if (result.granted !== (choice === "grant")) throw new Error("Account marketing consent was not confirmed");
  return result.granted;
}

export function saveStudioMetaConsent(granted: boolean) {
  document.cookie = granted
    ? `${STUDIO_META_CONSENT_COOKIE}=granted; Path=/; Max-Age=2592000; SameSite=Lax; Secure`
    : `${STUDIO_META_CONSENT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax; Secure`;
  if (!granted) document.cookie = `${STUDIO_META_CLICK_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax; Secure`;
  window.dispatchEvent(new Event(STUDIO_META_CONSENT_EVENT));
}

export function rememberStudioMetaClick(value: string | null) {
  const click = readMetaAdClick(value);
  if (!click || !hasStudioMetaConsent(document.cookie) || readStudioMetaClickCookie(document.cookie)) return;
  document.cookie = `${STUDIO_META_CLICK_COOKIE}=fb.1.${Date.now()}.${click}; Path=/; Max-Age=2592000; SameSite=Lax; Secure`;
}
