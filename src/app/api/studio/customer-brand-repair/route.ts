import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { prisma } from "@/lib/prisma";
import { downloadStudioMedia } from "@/lib/vercel-blob-config";
import { persistLiveProductionBytes } from "@/server/studio/live-local-media";
import { repairCheffApronLocally } from "@/server/studio/cheff-brand-repair";
import { brandRepairChatReply } from "@/lib/studio-cheff-brand";
import { readLiveProduction } from "@/server/studio/customer-live-production";
import { saveCustomerChatDraft, readCustomerChatDraft } from "@/server/studio/customer-chat-draft-store";

export const runtime = "nodejs";

async function downloadBytes(url: string): Promise<Buffer> {
  const response = await downloadStudioMedia(url);
  if (!response.ok) throw new Error("MEDIA_DOWNLOAD_FAILED");
  return Buffer.from(await response.arrayBuffer());
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = await request.json().catch(() => null) as { projectId?: string; confirm?: boolean } | null;
  const projectId = body?.projectId?.trim() ?? "";
  if (!projectId) return NextResponse.json({ ok: false, code: "PROJECT_REQUIRED", providerCalls: 0, hcConsumed: 0 }, { status: 400 });
  const live = await readLiveProduction(user.id, projectId);
  const plateUrl = live?.shots?.[0]?.plateUrl;
  if (!plateUrl) return NextResponse.json({ ok: false, code: "PLATE_MISSING", providerCalls: 0, hcConsumed: 0 }, { status: 404 });
  const character = await prisma.studioCharacter.findFirst({
    where: { ownerId: user.id, id: "cmxgs7c7h000xkw08txg58duk" },
    select: { referenceImageUrl: true },
  });
  if (!character?.referenceImageUrl) {
    return NextResponse.json({ ok: false, code: "REFERENCE_MISSING", providerCalls: 0, hcConsumed: 0 }, { status: 404 });
  }
  if (body?.confirm !== true) {
    return NextResponse.json({
      ok: true,
      localRepairPossible: true,
      chargedHc: 0,
      providerCalls: 0,
      paidStarted: false,
      reply: brandRepairChatReply({
        plateText: "HomeCheff CHEF",
        authorizedReferenceText: "HomeCheff CHEF",
        localRepairPossible: true,
        paidRegenHc: 12,
      }),
    });
  }
  const repaired = await repairCheffApronLocally({
    plate: await downloadBytes(plateUrl),
    authorizedPortrait: await downloadBytes(character.referenceImageUrl),
  });
  const stored = await persistLiveProductionBytes({
    ownerId: user.id,
    pathname: `studio/${user.id}/live/${projectId}/scene-1-brand-repair.png`,
    body: repaired,
    contentType: "image/png",
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "local-brand-repair", provider: "local" },
  });
  const draft = await readCustomerChatDraft(user.id, projectId);
  if (draft) {
    const reply = "De startplaat is lokaal hersteld met de officiële HomeCheff-letters en de geautoriseerde CHEFF-portretletters. Er is geen beeldgenerator gebruikt. De kwaliteitscontrole blijft aan. Er is 0 HC afgeschreven.";
    await saveCustomerChatDraft(user.id, projectId, {
      ...draft,
      studioReplies: [...(draft.studioReplies ?? []), reply],
    });
  }
  return NextResponse.json({
    ok: true,
    repairedUrl: stored.url,
    previewUrl: `/api/studio/owned-media?projectId=${encodeURIComponent(projectId)}&kind=live-plate&id=scene-1`,
    chargedHc: 0,
    providerCalls: 0,
    paidStarted: false,
  });
}
