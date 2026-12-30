/**
 * User-bound chat draft storage on the existing project handoff.
 * Session storage is only a cache.
 */

import { prisma } from "@/lib/prisma";
import { emptyChatProductionDraft, type ChatProductionDraft } from "@/lib/studio-chat-production-draft";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export async function readCustomerChatDraft(ownerId: string, projectId: string): Promise<ChatProductionDraft | null> {
  const project = await prisma.animationProject.findFirst({
    where: { id: projectId, ownerId },
    select: { studioHandoffJson: true },
  });
  if (!project) return null;
  const stored = asRecord(project.studioHandoffJson).chatProductionDraft;
  if (!stored || typeof stored !== "object") return null;
  return { ...emptyChatProductionDraft(), ...(stored as ChatProductionDraft), projectId, paidStarted: false };
}

export async function saveCustomerChatDraft(ownerId: string, projectId: string, draft: ChatProductionDraft): Promise<ChatProductionDraft> {
  const next = { ...draft, projectId, paidStarted: false as const };
  for (let attempt = 0; attempt < 3; attempt++) {
    const project = await prisma.animationProject.findFirst({
      where: { id: projectId, ownerId },
      select: { studioHandoffJson: true, updatedAt: true },
    });
    if (!project) throw new Error("PROJECT_NOT_FOUND");
    const saved = await prisma.animationProject.updateMany({
      where: { id: projectId, ownerId, updatedAt: project.updatedAt },
      data: {
        studioHandoffJson: {
          ...asRecord(project.studioHandoffJson),
          chatProductionDraft: next,
        },
      },
    });
    if (saved.count === 1) return next;
  }
  throw new Error("CHAT_DRAFT_CHANGED");
}

export async function readLatestCustomerChatDraft(ownerId: string): Promise<ChatProductionDraft | null> {
  const project = await prisma.animationProject.findFirst({
    where: { ownerId, status: { in: ["draft", "concept"] } },
    orderBy: { updatedAt: "desc" },
    select: { id: true, studioHandoffJson: true },
  });
  if (!project) return null;
  const stored = asRecord(project.studioHandoffJson).chatProductionDraft;
  if (!stored || typeof stored !== "object") return null;
  return { ...emptyChatProductionDraft(), ...(stored as ChatProductionDraft), projectId: project.id, paidStarted: false };
}

export async function ensureCustomerChatProject(ownerId: string, title: string, projectId?: string): Promise<string> {
  if (projectId) {
    const owned = await prisma.animationProject.findFirst({
      where: { id: projectId, ownerId },
      select: { id: true },
    });
    if (owned) return owned.id;
  }
  void title;
  const created = await prisma.animationProject.create({
    data: {
      ownerId,
      title,
      status: "draft",
      studioHandoffJson: { chatProductionDraft: emptyChatProductionDraft() },
    },
    select: { id: true },
  });
  return created.id;
}
