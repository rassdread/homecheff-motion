/**
 * Browser helper for the existing Studio chat.
 * It talks to the capability API and never imports the server registry.
 */

import type { LocalMontageJobStatus } from "@/lib/studio-local-montage-status";

export type ChatCapabilityTurn = {
  reply: string;
  previewUrl?: string | null;
  downloadUrl?: string | null;
  projectId?: string | null;
  job?: LocalMontageJobStatus | null;
  retryable?: boolean;
  pending?: {
    capabilityId: string;
    message: string;
    hc: number | null;
    projectId?: string | null;
    sourceVersion?: number;
  } | null;
};

type CapabilityPlanResponse = {
  ok?: boolean;
  sourceVersion?: number;
  plan?: {
    capability?: { id: string; requiresApproval?: boolean } | null;
    hc?: number | null;
    missing?: string[];
    requiresApproval?: boolean;
    executionAvailable?: false;
    replyNl?: string;
  };
};

type CapabilityExecuteResponse = {
  ok?: boolean;
  job?: LocalMontageJobStatus;
  reply?: string;
  previewUrl?: string | null;
  downloadUrl?: string | null;
  projectId?: string | null;
  proposal?: boolean;
  hc?: number | null;
  capabilityId?: string;
};

export async function runChatCapabilityTurn(input: {
  message: string;
  assetIds?: string[];
  audioAssetIds?: string[];
  audioAssetId?: string | null;
  musicAssetId?: string | null;
  sfxAssetId?: string | null;
  projectId?: string | null;
  characterId?: string;
  text?: string;
  voiceId?: string;
  consentConfirmed?: boolean;
  confirmed?: boolean;
  capabilityId?: string;
  sourceVersion?: number;
}): Promise<ChatCapabilityTurn | null> {
  const planned = input.confirmed && input.capabilityId ? null : await fetch("/api/studio/capabilities", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: input.message,
      projectId: input.projectId,
      present: {
        prompt: input.message,
        message: input.message,
        video: Boolean(input.assetIds?.length),
        audio: Boolean(input.audioAssetId),
        project: Boolean(input.projectId),
        text: input.text,
        voiceId: input.voiceId,
      },
    }),
  }).then((response) => response.json()).catch(() => null) as CapabilityPlanResponse | null;
  const capabilityId = input.capabilityId || planned?.plan?.capability?.id;
  if (!capabilityId) return null;
  if (planned?.plan?.executionAvailable === false) return { reply: planned.plan.replyNl ?? "Deze aanpassing is nog niet uitvoerbaar." };
  if ((capabilityId === "text_layers_local" || capabilityId === "montage_local") && planned?.plan?.missing?.includes("project")) {
    return { reply: planned.plan.replyNl || "Selecteer eerst je eigen productie." };
  }
  const needsApproval = (planned?.plan?.hc ?? 0) > 0 || planned?.plan?.requiresApproval === true || capabilityId === "montage_local";
  if (needsApproval && input.confirmed !== true) {
    return {
      reply: planned?.plan?.replyNl || "Ik start pas na jouw expliciete goedkeuring.",
      pending: { capabilityId, message: input.message, hc: planned?.plan?.hc ?? null, projectId: input.projectId, sourceVersion: planned?.sourceVersion },
    };
  }
  const ownedMontage = capabilityId === "montage_local" && input.confirmed && !input.sourceVersion && input.audioAssetIds;
  const executed = await fetch(ownedMontage ? "/api/studio/chat-media" : "/api/studio/capabilities", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      capabilityId,
      action: ownedMontage ? "montage" : undefined,
      confirmed: input.confirmed === true || !needsApproval,
      message: input.message,
      prompt: input.message,
      text: input.text,
      assetIds: input.assetIds,
      audioAssetIds: input.audioAssetIds,
      audioAssetId: input.audioAssetId,
      musicAssetId: input.musicAssetId,
      sfxAssetId: input.sfxAssetId,
      projectId: input.projectId,
      sourceVersion: input.sourceVersion,
      characterId: input.characterId,
      voiceId: input.voiceId,
      consentConfirmed: input.consentConfirmed === true,
    }),
  }).then((response) => response.status >= 500 ? null : response.json()).catch(() => null) as CapabilityExecuteResponse | null;
  if (!executed) {
    const retryable = input.confirmed === true && (capabilityId === "montage_local" || (capabilityId === "text_layers_local" && Boolean(input.sourceVersion)));
    return { retryable, reply: retryable
      ? "Studio heeft geen ontvangstbevestiging gekregen. Controleer de status of bevestig hetzelfde voorstel opnieuw."
      : "Studio heeft geen antwoord ontvangen. Controleer je project voordat je opnieuw bevestigt." };
  }
  if (executed.proposal) {
    return {
      reply: executed.reply || planned?.plan?.replyNl || "Ik start pas na jouw expliciete goedkeuring.",
      pending: { capabilityId, message: input.message, hc: executed.hc ?? planned?.plan?.hc ?? null, projectId: input.projectId, sourceVersion: planned?.sourceVersion },
    };
  }
  return {
    reply: executed.reply || (executed as { replyNl?: string }).replyNl || (executed.ok === false
      ? "Studio kon de opdracht niet bevestigen. Controleer je project."
      : planned?.plan?.replyNl || "Het resultaat staat in dit gesprek."),
    previewUrl: executed.previewUrl,
    downloadUrl: executed.downloadUrl,
    projectId: executed.projectId,
    job: executed.job,
  };
}
