import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { localVideoAnalysisReply, type LocalVideoAnalysis } from "@/lib/studio-chat-media";
import { getLibraryAssetForOwner } from "@/server/studio-library/library-asset-service";
import { serializeLibraryAsset } from "@/server/studio-library/serialize";
import { readLocalVision } from "@/server/studio/studio-2-media-store";
import { makeCustomerOwnedMontage } from "@/server/studio/owned-montage-job";
import { legacyMontageAudio } from "@/lib/studio-owned-montage";
import { saveCustomerChatDraft, readCustomerChatDraft } from "@/server/studio/customer-chat-draft-store";
import { executeRegisteredStudioCapability } from "@/server/studio/studio-capability-executor";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = await request.json().catch(() => null) as {
    action?: string;
    projectId?: string;
    assetIds?: string[];
    audioAssetIds?: string[];
    audioAssetId?: string | null;
    musicAssetId?: string | null;
    sfxAssetId?: string | null;
    message?: string;
    confirmed?: boolean;
  } | null;
  const assetIds = Array.isArray(body?.assetIds) ? body.assetIds.filter((id) => typeof id === "string" && id.trim()) : [];
  if (body?.action === "analyze") {
    const items: LocalVideoAnalysis[] = [];
    for (const assetId of assetIds) {
      const asset = await getLibraryAssetForOwner(assetId, user.id);
      if (!asset) return NextResponse.json({ ok: false, code: "ASSET_NOT_OWNED", chargedHc: 0, providerCalls: 0 }, { status: 403 });
      const serialized = serializeLibraryAsset(asset);
      const vision = asset.backingStore === "local_media" ? await readLocalVision(user.id, asset.id) : null;
      items.push({
        assetId: asset.id,
        fileName: asset.title,
        durationSeconds: serialized.durationSeconds,
        aspectRatio: serialized.aspectRatio,
        width: serialized.width,
        height: serialized.height,
        hasAudio: serialized.technical?.hasAudio === true,
        subtitleStreams: serialized.technical?.subtitleStreams ?? 0,
        shots: Array.isArray(serialized.technical?.shots) ? serialized.technical!.shots as Array<{ start: number; end: number }> : [],
        labels: vision && vision.ok ? vision.labels : [],
        chargedHc: 0,
        semanticStatus: "not_offered",
      });
    }
    const reply = localVideoAnalysisReply(items);
    if (body.projectId) {
      const draft = await readCustomerChatDraft(user.id, body.projectId);
      if (draft) {
        const replies = [...(draft.studioReplies ?? [])];
        if (replies[replies.length - 1] !== reply) replies.push(reply);
        await saveCustomerChatDraft(user.id, body.projectId, { ...draft, studioReplies: replies });
      }
    }
    return NextResponse.json({ ok: true, reply, items, chargedHc: 0, providerCalls: 0, paidStarted: false });
  }
  if (body?.action === "semantic-plan" || body?.action === "semantic-analyze") {
    const result = await executeRegisteredStudioCapability({
      ownerId: user.id,
      capabilityId: "semantic_video_analysis",
      confirmed: body.action === "semantic-analyze" && body.confirmed === true,
      assetIds,
    });
    return NextResponse.json({ ...result, paidStarted: false, providerCalls: 0, hcConsumed: 0 }, { status: result.ok === false ? 409 : 200 });
  }
  if (body?.action === "montage") {
    if (body.confirmed !== true) return NextResponse.json({ ok: true, proposal: true, hc: 0,
      reply: "Ik monteer je bestaande bronnen tot een bewerkbare privéproductie. Kosten: 0 HC.", chargedHc: 0, providerCalls: 0 });
    const audio = Array.isArray(body.audioAssetIds) ? { audioAssetIds: body.audioAssetIds, message: body.message ?? "" }
      : legacyMontageAudio(body, body.message ?? "");
    const result = await makeCustomerOwnedMontage({
      ownerId: user.id,
      projectId: typeof body.projectId === "string" ? body.projectId : undefined,
      videoAssetIds: assetIds,
      ...audio,
    });
    return NextResponse.json({ ...result, paidStarted: false }, { status: result.ok ? (result.queued ? 202 : 200) : result.status });
  }
  return NextResponse.json({ ok: false, code: "UNKNOWN_ACTION", chargedHc: 0, providerCalls: 0 }, { status: 400 });
}
