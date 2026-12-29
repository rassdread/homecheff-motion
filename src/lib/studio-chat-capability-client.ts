/**
 * Browser helper for the existing Studio chat.
 * It talks to the capability API and never imports the server registry.
 */

export type ChatCapabilityTurn = {
  reply: string;
  previewUrl?: string | null;
  downloadUrl?: string | null;
  projectId?: string | null;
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
  const planned = await fetch("/api/studio/capabilities", {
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
  const paid = (planned?.plan?.hc ?? 0) > 0 || planned?.plan?.requiresApproval === true;
  if (paid && input.confirmed !== true) {
    return {
      reply: planned?.plan?.replyNl || "Ik start pas na jouw expliciete goedkeuring.",
      pending: { capabilityId, message: input.message, hc: planned?.plan?.hc ?? null, projectId: input.projectId, sourceVersion: planned?.sourceVersion },
    };
  }
  const executed = await fetch("/api/studio/capabilities", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      capabilityId,
      confirmed: input.confirmed === true || !paid,
      message: input.message,
      prompt: input.message,
      text: input.text,
      assetIds: input.assetIds,
      audioAssetId: input.audioAssetId,
      musicAssetId: input.musicAssetId,
      sfxAssetId: input.sfxAssetId,
      projectId: input.projectId,
      sourceVersion: input.sourceVersion,
      characterId: input.characterId,
      voiceId: input.voiceId,
      consentConfirmed: input.consentConfirmed === true,
    }),
  }).then((response) => response.json()).catch(() => null) as CapabilityExecuteResponse | null;
  if (!executed) {
    return { reply: "De functie kon in dit gesprek niet worden uitgevoerd. Er is niets extra afgeschreven." };
  }
  if (executed.proposal) {
    return {
      reply: executed.reply || planned?.plan?.replyNl || "Ik start pas na jouw expliciete goedkeuring.",
      pending: { capabilityId, message: input.message, hc: executed.hc ?? planned?.plan?.hc ?? null, projectId: input.projectId, sourceVersion: planned?.sourceVersion },
    };
  }
  return {
    reply: executed.reply || (executed as { replyNl?: string }).replyNl || planned?.plan?.replyNl || "Het resultaat staat in dit gesprek.",
    previewUrl: executed.previewUrl,
    downloadUrl: executed.downloadUrl,
    projectId: executed.projectId,
  };
}
