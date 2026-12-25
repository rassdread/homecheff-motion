import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { downloadStudioMedia } from "@/lib/vercel-blob-config";
import { persistLiveProductionBytes } from "@/server/studio/live-local-media";
import { neutralizeCheffClothingLocally } from "@/server/studio/cheff-clothing-neutralize";
import { readLiveProduction } from "@/server/studio/customer-live-production";
import { saveLiveProductionState } from "@/server/studio/live-montage-job";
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
  if (!plateUrl || !live) return NextResponse.json({ ok: false, code: "PLATE_MISSING", providerCalls: 0, hcConsumed: 0 }, { status: 404 });
  if (body?.confirm !== true) {
    return NextResponse.json({
      ok: true,
      localRepairPossible: true,
      chargedHc: 0,
      providerCalls: 0,
      paidStarted: false,
      reply: "De startplaat kan lokaal worden hersteld naar een neutraal schort zonder CHEF, CHEFF of HomeCheff-tekst. De originele personageportretten blijven ongewijzigd. Er is geen beeldgenerator nodig. De kwaliteitscontrole blijft aan. Er wordt 0 HC afgeschreven.",
    });
  }
  const original = await downloadBytes(plateUrl);
  await persistLiveProductionBytes({
    ownerId: user.id,
    pathname: `studio/${user.id}/live/${projectId}/scene-1-plate-branded.png`,
    body: original,
    contentType: "image/png",
    addRandomSuffix: false,
    allowOverwrite: false,
    context: { uploadTarget: "local-brand-repair", provider: "local" },
  }).catch(() => undefined);
  const repaired = await neutralizeCheffClothingLocally(original);
  const stored = await persistLiveProductionBytes({
    ownerId: user.id,
    pathname: `studio/${user.id}/live/${projectId}/scene-1-plate.png`,
    body: repaired,
    contentType: "image/png",
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "local-brand-repair", provider: "local" },
  });
  live.shots[0]!.plateUrl = stored.url;
  live.shots[0]!.plateNeutralized = true;
  live.shots[0]!.plateApproved = false;
  await saveLiveProductionState(projectId, live);
  const draft = await readCustomerChatDraft(user.id, projectId);
  if (draft) {
    const reply = "De startplaat is lokaal hersteld naar een neutraal schort zonder merktekst. De originele personageportretten zijn niet overschreven. Er is geen beeldgenerator gebruikt. De kwaliteitscontrole blijft aan. Er is 0 HC afgeschreven.";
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
