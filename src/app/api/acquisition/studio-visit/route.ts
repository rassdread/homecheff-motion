import {
  sendStudioMetaEvents,
  studioMetaAcceptsRequest,
  studioMetaDeliveryConfig,
  studioMetaVisitEvents,
} from "@/server/acquisition/studio-meta";

function noContent() {
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  const config = studioMetaDeliveryConfig();
  if (!config || !studioMetaAcceptsRequest(request)) return noContent();
  if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) return noContent();
  const length = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(length) || length < 1 || length > 1024) return noContent();
  const body: unknown = await request.json().catch(() => null);
  const events = studioMetaVisitEvents(config, request, body);
  await sendStudioMetaEvents(config, events);
  return noContent();
}
