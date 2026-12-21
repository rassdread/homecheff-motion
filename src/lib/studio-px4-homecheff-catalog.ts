/**
 * Studio server → HomeCheff owner catalog. HMAC, no client seller ids.
 */

import { homecheffIdentityOrigin } from "@/lib/identity/sso/exchange-client";
import { signStudioSourceContextRequest } from "@/lib/studio-px4-source-context";
import { HOMECHEFF_CATALOG_SOURCE_ID, type MarketplaceItem } from "@/lib/studio-homecheff-marketplace";
import { PX4_HOMECHEFF_FETCH_TIMEOUT_MS } from "@/lib/studio-px4-homecheff-fetch";

function studioContextSecrets(): string[] {
  return [
    process.env.STUDIO_SSO_CLIENT_SECRET?.trim() ?? "",
    process.env.STUDIO_SSO_CLIENT_SECRET_PREVIOUS?.trim() ?? "",
  ].filter(Boolean);
}

export async function fetchHomecheffOwnerCatalog(input: {
  centralUserId: string;
  query?: string;
  adminPromo?: boolean;
}): Promise<{ ok: true; items: MarketplaceItem[]; seller?: { hasSellerProfile: boolean; companyName: string | null; subscriptionActive: boolean; subscriptionName: string | null } } | { ok: false; reason: "unauthenticated" | "unresolved" }> {
  if (!input.centralUserId.trim()) return { ok: false, reason: "unauthenticated" };
  const secret = studioContextSecrets()[0];
  if (!secret) return { ok: false, reason: "unresolved" };
  let origin: string;
  try {
    origin = homecheffIdentityOrigin();
  } catch {
    return { ok: false, reason: "unresolved" };
  }
  const timestampSec = Math.floor(Date.now() / 1000);
  const signature = signStudioSourceContextRequest({
    secret,
    timestampSec,
    centralUserId: input.centralUserId,
    sourceType: "catalog",
    sourceId: HOMECHEFF_CATALOG_SOURCE_ID,
  });
  const params = new URLSearchParams();
  if (input.query?.trim()) params.set("q", input.query.trim().slice(0, 80));
  if (input.adminPromo) params.set("scope", "promo");
  const url = `${origin}/api/internal/studio/owner-catalog?${params.toString()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PX4_HOMECHEFF_FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        "x-studio-context-timestamp": String(timestampSec),
        "x-studio-context-signature": signature,
        "x-studio-central-user-id": input.centralUserId,
        ...(process.env.STUDIO_SSO_CLIENT_ID?.trim() ? { "x-sso-client-id": process.env.STUDIO_SSO_CLIENT_ID.trim() } : {}),
        ...(process.env.HOMECHEFF_VERCEL_BYPASS_SECRET?.trim() ? { "x-vercel-protection-bypass": process.env.HOMECHEFF_VERCEL_BYPASS_SECRET.trim() } : {}),
      },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, reason: "unresolved" };
    const json = (await res.json()) as { items?: MarketplaceItem[]; seller?: { hasSellerProfile: boolean; companyName: string | null; subscriptionActive: boolean; subscriptionName: string | null } };
    return { ok: true, items: Array.isArray(json.items) ? json.items : [], seller: json.seller };
  } catch {
    return { ok: false, reason: "unresolved" };
  } finally {
    clearTimeout(timer);
  }
}
