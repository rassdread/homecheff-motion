/**
 * Persist Studio first-touch acquisition + activation (deduped, never overwrite).
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  hasStudioUtmSignal,
  parseStudioUtmCookieValue,
  type StudioUtmCapture,
} from "@/lib/acquisition/utm-persistence";

export const STUDIO_ACTIVATION_KIND_EXPORT = "animation_export";
export const STUDIO_ACTIVATION_KIND_RENDER_VERSION = "project_render_version";

export type StudioActivationKind =
  | typeof STUDIO_ACTIVATION_KIND_EXPORT
  | typeof STUDIO_ACTIVATION_KIND_RENDER_VERSION;

/**
 * Upsert first-touch once on StudioAccount. Never overwrites an existing capture.
 */
export async function upsertStudioAcquisitionFirstTouch(
  userId: string,
  capture: StudioUtmCapture | null | undefined,
): Promise<boolean> {
  if (!hasStudioUtmSignal(capture) || !capture) return false;
  const updated = await prisma.studioAccount.updateMany({
    where: { userId, acquisitionFirstTouch: { equals: Prisma.AnyNull } },
    data: {
      acquisitionFirstTouch: capture as unknown as Prisma.InputJsonValue,
    },
  });
  return updated.count === 1;
}

export async function readStudioCheckoutCampaignTouch(userId: string, browserTouch: StudioUtmCapture | null) {
  // Withdrawing optional campaign cookies removes this signal. The historical
  // account snapshot alone does not authorize forwarding a new checkout touch.
  if (!hasStudioUtmSignal(browserTouch)) return null;
  const account = await prisma.studioAccount.findUnique({
    where: { userId },
    select: { acquisitionFirstTouch: true },
  });
  if (!account?.acquisitionFirstTouch) return null;
  return parseStudioUtmCookieValue(JSON.stringify(account.acquisitionFirstTouch));
}

/**
 * STUDIO_ACTIVATED = first successful AnimationExport or ProjectRenderVersion completed.
 * Sets acquisitionActivatedAt once (never overwrite).
 */
export async function recordStudioAcquisitionActivation(
  userId: string,
  kind: StudioActivationKind,
): Promise<boolean> {
  if (!userId) return false;
  try {
    const updated = await prisma.studioAccount.updateMany({
      where: { userId, acquisitionActivatedAt: null },
      data: {
        acquisitionActivatedAt: new Date(),
        acquisitionActivationKind: kind,
      },
    });
    return updated.count > 0;
  } catch (err) {
    console.error("[studio-acquisition] activation record failed", err);
    return false;
  }
}

/** Resolve owner and record activation for a completed AnimationExport project. */
export async function recordStudioAcquisitionActivationForProject(
  projectId: string,
  kind: StudioActivationKind = STUDIO_ACTIVATION_KIND_EXPORT,
): Promise<void> {
  try {
    const project = await prisma.animationProject.findUnique({
      where: { id: projectId },
      select: { ownerId: true },
    });
    if (!project?.ownerId) return;
    await recordStudioAcquisitionActivation(project.ownerId, kind);
  } catch (err) {
    console.error("[studio-acquisition] project activation failed", err);
  }
}
