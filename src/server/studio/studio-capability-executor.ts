/**
 * Executes only registered, authorized Studio capabilities.
 * Paid work stays blocked until explicit confirmation.
 */

import { assembleOwnedChatMedia } from "@/server/studio/chat-media-montage";
import { getLibraryAssetForOwner } from "@/server/studio-library/library-asset-service";
import { serializeLibraryAsset } from "@/server/studio-library/serialize";
import { readLocalVision } from "@/server/studio/studio-2-media-store";
import { localVideoAnalysisReply, type LocalVideoAnalysis } from "@/lib/studio-chat-media";
import { planSemanticVideoAnalysis, representativeSampleTimestamps } from "@/lib/studio-semantic-video-analysis";
import { assertRegisteredExecutableCapability } from "@/lib/studio-universal-director";
import { capabilityHc } from "@/lib/studio-universal-capability-registry";

export async function executeRegisteredStudioCapability(input: {
  ownerId: string;
  capabilityId: string;
  confirmed?: boolean;
  assetIds?: string[];
  audioAssetId?: string | null;
  message?: string;
}): Promise<Record<string, unknown>> {
  const capability = assertRegisteredExecutableCapability(input.capabilityId);
  const hc = capabilityHc(capability);
  if (capability.requiresApproval && input.confirmed !== true) {
    return {
      ok: true,
      capabilityId: capability.id,
      proposal: true,
      hc,
      confirmed: false,
      paidStarted: false,
      providerCalls: 0,
      hcReserved: 0,
      hcConsumed: 0,
      reply: `${capability.descriptionNl} Verwachte kosten: ${hc ?? "onbekend"} HC. Start pas na goedkeuring.`,
    };
  }
  if (capability.chatBudgetClass === "paid" && input.confirmed !== true) {
    return {
      ok: false,
      code: "APPROVAL_REQUIRED",
      paidStarted: false,
      providerCalls: 0,
      hcReserved: 0,
      hcConsumed: 0,
    };
  }

  if (capability.id === "local_video_analysis") {
    const items: LocalVideoAnalysis[] = [];
    for (const assetId of input.assetIds ?? []) {
      const asset = await getLibraryAssetForOwner(assetId, input.ownerId);
      if (!asset) return { ok: false, code: "ASSET_NOT_OWNED", chargedHc: 0, providerCalls: 0 };
      const serialized = serializeLibraryAsset(asset);
      const vision = asset.backingStore === "local_media" ? await readLocalVision(input.ownerId, asset.id) : null;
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
    return {
      ok: true,
      capabilityId: capability.id,
      reply: localVideoAnalysisReply(items),
      items,
      paidStarted: false,
      providerCalls: 0,
      hcConsumed: 0,
    };
  }

  if (capability.id === "semantic_video_analysis") {
    const plan = planSemanticVideoAnalysis({
      hasOwnedVideo: Boolean(input.assetIds?.length),
      confirmed: input.confirmed,
    });
    if (!input.confirmed) {
      return { ok: true, ...plan, paidStarted: false, providerCalls: 0, hcConsumed: 0 };
    }
    const samples = [];
    for (const assetId of input.assetIds ?? []) {
      const asset = await getLibraryAssetForOwner(assetId, input.ownerId);
      if (!asset) return { ok: false, code: "ASSET_NOT_OWNED", chargedHc: 0, providerCalls: 0 };
      const serialized = serializeLibraryAsset(asset);
      const shots = Array.isArray(serialized.technical?.shots)
        ? (serialized.technical!.shots as Array<{ start: number }>).map((shot) => shot.start)
        : [];
      samples.push({
        assetId,
        timestamps: representativeSampleTimestamps(serialized.durationSeconds, shots),
      });
    }
    return {
      ok: true,
      capabilityId: capability.id,
      plan,
      samples,
      semanticStatus: "awaiting_paid_provider",
      reply: `${plan.replyNl} Representatieve momenten zijn bepaald. De betaalde beeldanalyse start niet in deze stap zonder aparte uitvoeringsgoedkeuring.`,
      paidStarted: false,
      providerCalls: 0,
      hcReserved: 0,
      hcConsumed: 0,
    };
  }

  if (capability.id === "montage_local") {
    const result = await assembleOwnedChatMedia({
      ownerId: input.ownerId,
      videoAssetIds: input.assetIds ?? [],
      audioAssetId: input.audioAssetId ?? null,
    });
    return { ...result, capabilityId: capability.id, paidStarted: false, providerCalls: 0, hcConsumed: 0 };
  }

  if (capability.id === "fase576_discovery_probe") {
    return {
      ok: true,
      capabilityId: capability.id,
      reply: "De geregistreerde testfunctie is ontdekt en aangestuurd zonder aparte chataanpassing.",
      paidStarted: false,
      providerCalls: 0,
      hcConsumed: 0,
    };
  }

  if (capability.chatBudgetClass === "paid" || capability.requiresApproval) {
    return {
      ok: true,
      capabilityId: capability.id,
      executor: capability.executor,
      hc,
      confirmed: input.confirmed === true,
      paidStarted: false,
      providerCalls: 0,
      hcReserved: 0,
      hcConsumed: 0,
      reply: `${capability.descriptionNl} De bestaande uitvoerder is ${capability.executor}. Betaalde generatie start hier niet automatisch.`,
    };
  }

  return {
    ok: true,
    capabilityId: capability.id,
    executor: capability.executor,
    paidStarted: false,
    providerCalls: 0,
    hcConsumed: 0,
    reply: capability.descriptionNl,
  };
}
