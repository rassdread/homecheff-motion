/**
 * Local owner review when the normal local session is missing.
 * Production hosts stay on the normal login. A signed review token is required.
 */

import { prisma } from "@/lib/prisma";
import { parseReviewToken } from "@/server/studio/live-notification-store";

function hostName(value: string | null): string {
  return (value ?? "").split(",")[0]?.trim().split(":")[0]?.toLowerCase() ?? "";
}

export function localOwnerReviewAllowed(input: { host: string | null; forwardedHost?: string | null }): boolean {
  if (process.env.VERCEL === "1" || process.env.RENDER === "true") return false;
  const host = hostName(input.host);
  if (host !== "localhost" && host !== "127.0.0.1") return false;
  const forwarded = hostName(input.forwardedHost ?? null);
  if (forwarded && forwarded !== "localhost" && forwarded !== "127.0.0.1") return false;
  return true;
}

export async function localOwnerFromReviewToken(input: {
  host: string | null;
  forwardedHost?: string | null;
  token: string;
  projectId: string;
}): Promise<{ id: string; email: string; role: string } | null> {
  if (!localOwnerReviewAllowed(input) || !input.token) return null;
  const parsed = parseReviewToken(input.token);
  if (!parsed || parsed.projectId !== input.projectId) return null;
  const project = await prisma.animationProject.findFirst({
    where: { id: input.projectId, ownerId: parsed.ownerId },
    select: { ownerId: true, owner: { select: { email: true, role: true } } },
  });
  if (!project) return null;
  return { id: project.ownerId, email: project.owner.email, role: project.owner.role };
}
