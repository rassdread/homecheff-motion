import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { hasStudioMetaConsent, readMetaAdClick, readStudioMetaClickCookie, studioMetaPage } from "@/lib/acquisition/studio-meta-policy";
import { OFFICIAL_STUDIO_ORIGIN } from "@/lib/public-origin";

const DATASET_ID = "1055469524190840";
const EVENTS_URL = `https://graph.facebook.com/v25.0/${DATASET_ID}/events`;
const EVENT_NAMES = ["PageView", "ViewContent", "InitiateCheckout", "StudioProductionStarted", "Purchase"] as const;
type EventName = typeof EVENT_NAMES[number];
type CheckoutKind = "credit_pack" | "subscription";

type Config = {
  token: string;
  eventKey: string;
  events: ReadonlySet<EventName>;
};

export function studioMetaDeliveryConfig(env: NodeJS.ProcessEnv = process.env): Config | null {
  // Meta documents that test_event_code is not an isolation boundary. Preview
  // and test runs must exercise this adapter with an injected, offline sender.
  if (env.VERCEL_ENV !== "production" || env.STUDIO_META_DELIVERY !== "enabled"
    || env.STUDIO_META_TEST_EVENT_CODE || env.STUDIO_META_DATASET_ID?.trim() !== DATASET_ID) return null;
  const configured = env.STUDIO_META_EVENTS?.split(",").map((event) => event.trim());
  if (!configured?.length || configured.some((event) => !EVENT_NAMES.some((name) => name === event))) return null;
  const events = new Set(EVENT_NAMES.filter((name) => configured.includes(name)));
  const token = env.STUDIO_META_ACCESS_TOKEN?.trim();
  const eventKey = env.STUDIO_META_EVENT_KEY?.trim();
  return token && eventKey && eventKey.length >= 32 ? { token, eventKey, events } : null;
}

export function studioMetaAcceptsRequest(request: Request) {
  return request.headers.get("origin") === OFFICIAL_STUDIO_ORIGIN
    && request.headers.get("sec-fetch-site") === "same-origin"
    && hasStudioMetaConsent(request.headers.get("cookie"));
}

export function studioMetaVisit(request: Request, body: unknown) {
  if (!studioMetaAcceptsRequest(request) || !body || typeof body !== "object" || Array.isArray(body)) return null;
  const { path, navigationId, fbclid } = body as Record<string, unknown>;
  const page = studioMetaPage(path);
  if (!page || typeof navigationId !== "string"
    || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(navigationId)) return null;
  return { page, navigationId, click: typeof fbclid === "string" ? readMetaAdClick(fbclid) : undefined };
}

function websiteIdentity(request: Request, now: number, click?: string) {
  const agent = request.headers.get("user-agent")?.slice(0, 512);
  if (!agent) return null;
  const adClick = readStudioMetaClickCookie(request.headers.get("cookie"), now);
  if (adClick || click) return { client_user_agent: agent, fbc: adClick ?? `fb.1.${now}.${click}` };
  // Only trust the header supplied by the production Vercel proxy.
  const ip = request.headers.get("x-vercel-forwarded-for")?.trim();
  return ip && isIP(ip) ? { client_user_agent: agent, client_ip_address: ip } : null;
}

export function studioMetaVisitEvents(config: Config, request: Request, body: unknown, now = Date.now()) {
  const visit = studioMetaVisit(request, body);
  if (!visit) return [];
  const identity = websiteIdentity(request, now, visit.click);
  if (!identity) return [];
  const names: EventName[] = visit.page.viewContent ? ["PageView", "ViewContent"] : ["PageView"];
  return names.filter((name) => config.events.has(name)).map((name) => {
    return makeEvent(config, name, visit.navigationId, visit.page.path, identity, now);
  });
}

export function studioMetaCheckoutEvents(
  config: Config,
  request: Request,
  checkout: { sessionId: string; kind: CheckoutKind },
  now = Date.now(),
) {
  if (!config.events.has("InitiateCheckout")
    || !studioMetaAcceptsRequest(request) || !/^cs_live_[A-Za-z0-9]+$/.test(checkout.sessionId)) return [];
  const identity = websiteIdentity(request, now);
  if (!identity) return [];
  const source = URL.parse(request.headers.get("referer") ?? "");
  const path = source?.origin === OFFICIAL_STUDIO_ORIGIN ? studioMetaPage(source.pathname)?.path : undefined;
  return [{
    ...makeEvent(config, "InitiateCheckout", checkout.sessionId, path ?? "/", identity, now),
    custom_data: { content_category: checkout.kind },
  }];
}

function makeEvent(
  config: Config,
  name: EventName,
  sourceId: string,
  path: string,
  identity: NonNullable<ReturnType<typeof websiteIdentity>> | { external_id: string[]; fbc?: string; client_user_agent?: string },
  now: number,
) {
  return {
    event_name: name,
    event_time: Math.floor(now / 1000),
    event_id: createHmac("sha256", config.eventKey).update(`studio:${name}:${sourceId}`).digest("hex"),
    action_source: "website",
    event_source_url: `${OFFICIAL_STUDIO_ORIGIN}${path}`,
    user_data: identity,
  };
}

type WireEvent = Omit<ReturnType<typeof makeEvent>, "event_source_url"> & {
  event_source_url?: string;
  custom_data?: { content_category: string; value?: number; currency?: string };
};

export function studioMetaAccountEvent(
  config: Config,
  userId: string,
  source: { jobId: string } | {
    paymentId: string; amountCents: number; currency: string; category: string; checkoutAgent?: string; checkoutPath?: string;
  },
  occurredAt: Date,
  adClick?: string | null,
): WireEvent | null {
  if (!config.events.has("jobId" in source ? "StudioProductionStarted" : "Purchase")) return null;
  const identity = {
    external_id: [createHmac("sha256", config.eventKey).update(`studio-account:${userId}`).digest("hex")],
    ...(adClick ? { fbc: adClick } : {}),
  };
  if ("jobId" in source) {
    const event: WireEvent = makeEvent(config, "StudioProductionStarted", source.jobId, "/", identity, occurredAt.getTime());
    delete event.event_source_url;
    return { ...event, action_source: "system_generated" };
  }
  const isRenewal = source.category === "subscription_cycle";
  // Meta requires the event's browser user agent for website conversions.
  // An old consent browser, or the Stripe webhook's own UA, is not that browser.
  if (!isRenewal && !source.checkoutAgent) return null;
  const { event_source_url: url, ...event } = makeEvent(config, "Purchase", source.paymentId,
    studioMetaPage(source.checkoutPath)?.path ?? "/", identity, occurredAt.getTime());
  return {
    ...event,
    action_source: isRenewal ? "system_generated" : "website",
    ...(isRenewal ? {} : {
      event_source_url: url,
      user_data: { ...identity, client_user_agent: source.checkoutAgent },
    }),
    custom_data: { content_category: source.category, value: source.amountCents / 100, currency: source.currency.toUpperCase() },
  };
}

export async function sendStudioMetaEvents(config: Config, data: WireEvent[], send: typeof fetch = fetch) {
  if (!data.length || data.some(({ event_name }) => !config.events.has(event_name))) return false;
  try {
    const response = await send(EVENTS_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${config.token}`, "content-type": "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(2_500),
      body: JSON.stringify({ data }),
    });
    if (!response.ok) return false;
    const result = await response.json() as { events_received?: number };
    return result.events_received === data.length;
  } catch {
    // Neither request, response, tokens, nor user data belong in app logs.
    return false;
  }
}
