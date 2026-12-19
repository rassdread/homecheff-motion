import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import type { SessionUser } from "@/server/auth/session";
import { tiktokInternalTesterAllowed } from "@/lib/tiktok/internal-access";

export async function requireTikTokInternalUser(): Promise<SessionUser | NextResponse> {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const headerStore = await headers();
  const allowed = tiktokInternalTesterAllowed({
    userId: user.id,
    role: user.role,
    email: user.email,
    host: headerStore.get("host"),
    forwardedHost: headerStore.get("x-forwarded-host"),
  });
  if (!allowed) {
    return NextResponse.json({ error: "Not found.", code: "not_found" }, { status: 404 });
  }
  return user;
}

export async function tiktokInternalAccessState(): Promise<
  { authenticated: false } | { authenticated: true; allowed: boolean; user: SessionUser }
> {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return { authenticated: false };
  const headerStore = await headers();
  return {
    authenticated: true,
    allowed: tiktokInternalTesterAllowed({
      userId: user.id,
      role: user.role,
      email: user.email,
      host: headerStore.get("host"),
      forwardedHost: headerStore.get("x-forwarded-host"),
    }),
    user,
  };
}
