import { getAuthenticatedUser } from "@/server/auth/session";
import { readStudioAccountMarketing, setStudioAccountMarketing } from "@/server/acquisition/studio-account-marketing";
import { STUDIO_ACCOUNT_MARKETING_POLICY } from "@/lib/acquisition/studio-account-marketing-policy";
import { readStudioMetaClickCookie } from "@/lib/acquisition/studio-meta-policy";
import { studioMetaDeliveryConfig } from "@/server/acquisition/studio-meta";

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "private, no-store" } });
}

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user?.isActive) return reply({}, 401);
  return reply({ granted: await readStudioAccountMarketing(user.id), policy: STUDIO_ACCOUNT_MARKETING_POLICY });
}

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") !== "same-origin"
    || request.headers.get("origin") !== new URL(request.url).origin
    || request.headers.get("content-type") !== "application/json") return reply({}, 403);
  const length = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(length) || length < 1 || length > 128) return reply({}, 400);
  const user = await getAuthenticatedUser();
  if (!user?.isActive) return reply({}, 401);
  const body = await request.json().catch(() => null);
  const choice = body?.choice;
  if (choice !== "grant" && choice !== "withdraw") return reply({}, 400);
  if (choice === "grant" && body.policy !== STUDIO_ACCOUNT_MARKETING_POLICY) return reply({}, 409);
  if (choice === "grant" && process.env.VERCEL_ENV === "production") {
    const events = studioMetaDeliveryConfig()?.events;
    if (!events?.has("StudioProductionStarted") && !events?.has("Purchase")) return reply({}, 409);
  }
  await setStudioAccountMarketing(user.id, choice, readStudioMetaClickCookie(request.headers.get("cookie")));
  return reply({ granted: choice === "grant", policy: STUDIO_ACCOUNT_MARKETING_POLICY });
}
