/**
 * Executes only registered, authorized Studio capabilities.
 * Paid work stays blocked until explicit confirmation.
 */

import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { readOwnedChatMediaBytes } from "@/server/studio/chat-media-montage";
import { makeCustomerOwnedMontage } from "@/server/studio/owned-montage-job";
import { legacyMontageAudio } from "@/lib/studio-owned-montage";
import { getLibraryAssetForOwner } from "@/server/studio-library/library-asset-service";
import { serializeLibraryAsset } from "@/server/studio-library/serialize";
import { readLocalVision } from "@/server/studio/studio-2-media-store";
import { localVideoAnalysisReply, type LocalVideoAnalysis } from "@/lib/studio-chat-media";
import { planSemanticVideoAnalysis, representativeSampleTimestamps } from "@/lib/studio-semantic-video-analysis";
import { assertRegisteredExecutableCapability } from "@/lib/studio-universal-director";
import { capabilityHc } from "@/lib/studio-universal-capability-registry";
import { planVoiceReuse, quoteSceneReplacement, requestsVoiceReuse } from "@/lib/studio-director-followup";
import { improveCustomerPrompt, suggestMusic, suggestVoices } from "@/lib/studio-director-suggestions";
import { loadDirectorMemory } from "@/server/studio/director-memory";
import { listPublicFreeMusicCatalog } from "@/lib/free-music/registry";
import { officialVoiceBinding, officialVoiceIdForSpeaker } from "@/lib/studio-character-voice-binding";
import { listLibraryAssetsForOwner } from "@/server/studio-library/library-asset-service";
import { billProviderAction } from "@/server/studio-account/bill-provider-action";
import { generateAssetReference } from "@/server/studio/studio-asset-reference-service";
import { generateImageBuffersFromPrompt } from "@/server/studio/studio-image-generation-core";
import { uploadStudioAssetReferenceBuffers } from "@/server/studio/studio-asset-reference-blob";
import { createStudioCharacter } from "@/server/studio/studio-character-service";
import { createStudioLocation } from "@/server/studio/studio-location-service";
import { createStudioProp } from "@/server/studio/studio-prop-service";
import { createStudioWorldProfile } from "@/server/studio/studio-world-profile-service";
import { generateStudioMusicAsset, generateStudioSfxAsset } from "@/server/studio/generate-studio-provider-audio";
import { generateCharacterVoicePreview } from "@/server/studio/generate-character-voice-preview";
import { cloneCharacterVoice } from "@/server/studio/clone-character-voice";
import { detectTextBlocksFromImageUrlWithTimeout } from "@/server/image-text-detection/detect-with-timeout";
import { analyzeAssetReferenceVisionWithOpenAi } from "@/server/studio/analyze-asset-reference-vision";
import { executeFusionWizardRender } from "@/server/editor/editor-fusion-render-service";
import { segmentByPrompt } from "@/server/editor/editor-segmentation-provider";
import { exportPublishProjectVideo } from "@/server/publish/publish-video-export-service";
import { persistPublishExportAndRegister } from "@/server/publish/publish-export-library-register";
import { createPhotoStoryProject, createSlideshowProject } from "@/lib/publish-photo-story";
import { createVoiceMessageProject } from "@/lib/publish-audio-workflows";
import { createPosterProject } from "@/lib/publish-poster";
import { withStudioCreditGate } from "@/server/studio-account/with-studio-credit-gate";
import type { SessionUser } from "@/server/auth/session";
import type { StudioAssetKind } from "@/types/studio-asset-creation";
import type { FusionWizardRenderRequest } from "@/server/editor/editor-fusion-render-service";
import { advanceLiveProduction, liveQuoteHash, readLiveProduction } from "@/server/studio/customer-live-production";
import { parseLiveCaptionEdit } from "@/lib/studio-live-caption-revision";
import { parseLiveTimelineEdit } from "@/lib/studio-live-timeline-edit";
import { enqueueLiveProduction } from "@/server/studio/live-production-queue";
import { enqueueLocalMontage } from "@/server/studio/local-montage-queue";
import { isolatedCertificationPaidAllowed } from "@/lib/studio-fase576d-isolated-certification";
import { ensureIsolatedCertificationWallet } from "@/server/studio/isolated-cert-wallet";
import { EVA_DUTCH_VOICE } from "@/lib/studio-affiliate-film-budget";
import { updateStudioCharacter } from "@/server/studio/studio-character-service";
import { generateStoryboardTranscript } from "@/server/studio/generate-storyboard-transcript";
import { translateLanguageTextLayers } from "@/lib/translate-language-text";

export type CapabilityExecutionInput = {
  ownerId: string;
  user?: Pick<SessionUser, "id" | "email" | "role">;
  capabilityId: string;
  confirmed?: boolean;
  assetIds?: string[];
  audioAssetId?: string | null;
  musicAssetId?: string | null;
  sfxAssetId?: string | null;
  message?: string;
  prompt?: string;
  text?: string;
  characterId?: string;
  consentConfirmed?: boolean;
  projectId?: string;
  sourceVersion?: number;
  voiceId?: string;
  fusion?: FusionWizardRenderRequest;
};

function userOf(input: CapabilityExecutionInput): Pick<SessionUser, "id" | "email" | "role"> {
  return input.user ?? { id: input.ownerId, email: "", role: "user" };
}

async function ownedUrl(ownerId: string, assetId: string): Promise<string | null> {
  const asset = await getLibraryAssetForOwner(assetId, ownerId);
  if (!asset) return null;
  return `/api/studio/library/media/${asset.id}`;
}

async function ownedDataUrl(ownerId: string, assetId: string): Promise<string | null> {
  const owned = await readOwnedChatMediaBytes(ownerId, assetId);
  if (!owned) return null;
  return `data:${owned.mimeType};base64,${owned.bytes.toString("base64")}`;
}

async function bill<T>(
  input: CapabilityExecutionInput,
  actionType: string,
  execute: () => Promise<T>,
  isFailure?: (result: T) => boolean,
): Promise<{ ok: true; result: T; hcConsumed: number } | { ok: false; code: string; reply: string }> {
  const billed = await billProviderAction({
    user: userOf(input),
    actionType,
    projectId: input.projectId,
    confirmed: input.confirmed === true,
    storage: { kind: "none" },
    execute,
    isFailure,
  });
  if ("blocked" in billed) {
    const body = await billed.blocked.json().catch(() => ({ code: "BILLING_BLOCKED" })) as { code?: string; error?: string };
    return { ok: false, code: body.code ?? "BILLING_BLOCKED", reply: body.error ?? "De betaalde stap is niet gestart." };
  }
  return { ok: true, result: billed.result, hcConsumed: billed.billing.estimatedCredits };
}

async function generateOwnedImage(input: CapabilityExecutionInput, kind: StudioAssetKind, prompt: string) {
  const generationId = randomUUID().replace(/-/g, "").slice(0, 24);
  const generated = await generateAssetReference(userOf(input), {
    kind,
    summaryPrompt: prompt,
    generationId,
  });
  if ("error" in generated) {
    throw new Error(generated.code);
  }
  return generated.data;
}

async function startLiveFromChat(input: CapabilityExecutionInput, capabilityId: string, replyPrefix: string): Promise<Record<string, unknown>> {
  const user = userOf(input);
  const messages = [input.message || input.prompt || "Maak een video."].filter(Boolean);
  const started = await advanceLiveProduction({
    userId: input.ownerId,
    email: user.email,
    role: user.role,
    messages,
    quoteHash: liveQuoteHash(messages, null),
    confirmed: true,
    projectId: input.projectId ?? null,
    title: null,
    stopBeforeMotion: capabilityId === "storyboard_generation" || capabilityId === "scene_generation",
  });
  if (!started.ok) {
    return {
      ok: false,
      code: "code" in started ? started.code : "PRODUCTION_FAILED",
      reply: "reason" in started && typeof started.reason === "string" ? started.reason : "De productie is niet gestart.",
      paidStarted: false,
      providerCalls: 0,
      hcConsumed: 0,
    };
  }
  if (started.projectId && (started.status === "generating" || started.status === "animating")) {
    await enqueueLiveProduction({
      ownerId: input.ownerId,
      email: user.email,
      role: user.role,
      projectId: started.projectId,
      quoteHash: liveQuoteHash(messages, null),
      phase: started.status === "animating" ? "animation" : "preproduction",
      messages,
      title: null,
    });
  }
  const live = started.projectId ? await readLiveProduction(input.ownerId, started.projectId) : null;
  const previewUrl = started.projectId
    ? `/api/studio/owned-media?projectId=${encodeURIComponent(started.projectId)}&kind=live-preview&id=${encodeURIComponent(started.projectId)}`
    : null;
  return {
    ok: true,
    capabilityId,
    projectId: started.projectId ?? null,
    status: started.status,
    previewUrl,
    downloadUrl: previewUrl,
    live,
    reply: `${replyPrefix} De productie loopt in dit gesprek. Andere goedgekeurde onderdelen blijven hergebruikt.`,
    paidStarted: started.providerCalls ? started.providerCalls > 0 : true,
    providerCalls: started.providerCalls ?? 0,
    hcConsumed: started.hcConsumed ?? 0,
  };
}

export async function executeRegisteredStudioCapability(input: CapabilityExecutionInput): Promise<Record<string, unknown>> {
  const capability = assertRegisteredExecutableCapability(input.capabilityId);
  const sceneQuote = capability.id === "scene_replacement" ? quoteSceneReplacement(input.message ?? "Vervang alleen scène 1") : null;
  const hc = sceneQuote?.hc ?? capabilityHc(capability);
  const zeroHc = capability.chatBudgetClass === "zero_hc" || capability.chatBudgetClass === "chat_budget" || hc === 0;
  if (sceneQuote && input.confirmed === true) {
    // The full production starter does not honor a single-scene quote.
    // Never open a reservation or hand this instruction to that starter.
    return { ok: false, code: "SCOPED_SCENE_EXECUTION_UNAVAILABLE", paidStarted: false, providerCalls: 0, hcConsumed: 0,
      reply: "Alleen de scène is in de prijsraming meegenomen. Deze wijziging kan nog niet geïsoleerd worden uitgevoerd; Studio heeft niets besteld of afgeschreven." };
  }
  if (capability.requiresApproval && input.confirmed !== true && !zeroHc) {
    return {
      ok: true,
      capabilityId: capability.id,
      proposal: true,
      quote: sceneQuote,
      hc,
      confirmed: false,
      paidStarted: false,
      providerCalls: 0,
      hcReserved: 0,
      hcConsumed: 0,
      reply: sceneQuote?.replyNl ?? `${capability.descriptionNl} Verwachte kosten: ${hc ?? "onbekend"} HC. Start pas na goedkeuring.`,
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
  if (!zeroHc && input.confirmed === true && isolatedCertificationPaidAllowed(userOf(input).email)) {
    await ensureIsolatedCertificationWallet({ userId: input.ownerId, email: userOf(input).email });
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
    if (input.message && parseLiveTimelineEdit(input.message)) {
      if (!input.projectId || input.confirmed !== true || !Number.isSafeInteger(input.sourceVersion) || (input.sourceVersion ?? 0) < 1) {
        return { ok: false, code: "TIMELINE_PROPOSAL_REQUIRED", reply: "Bevestig het montagevoorstel voor je huidige privéversie. Er is niets aangepast.", hcConsumed: 0 };
      }
      return enqueueLocalMontage(input.ownerId, input.projectId, { kind: "timeline", sourceVersion: input.sourceVersion!, instruction: input.message });
    }
    if (!input.confirmed) return { ok: true, capabilityId: capability.id, proposal: true, hc: 0, providerCalls: 0, hcConsumed: 0,
      reply: "Ik monteer je bestaande bronnen tot een bewerkbare privéproductie. Kosten: 0 HC." };
    const result = await makeCustomerOwnedMontage({
      ownerId: input.ownerId,
      projectId: input.projectId ?? undefined,
      videoAssetIds: input.assetIds ?? [],
      ...legacyMontageAudio(input, input.message ?? ""),
    });
    return { ...result, capabilityId: capability.id, paidStarted: false, providerCalls: 0, hcConsumed: 0 };
  }

  if (capability.id === "fase576_discovery_probe" || capability.id.startsWith("fase576")) {
    return {
      ok: true,
      capabilityId: capability.id,
      reply: "De geregistreerde testfunctie is ontdekt en aangestuurd zonder aparte chataanpassing.",
      result: { ack: true },
      paidStarted: false,
      providerCalls: 0,
      hcConsumed: 0,
    };
  }

  if (capability.id === "character_reuse" || requestsVoiceReuse(input.message ?? "")) {
    const memory = await loadDirectorMemory(input.ownerId);
    const rememberedCharacter = memory.characters.find((character) => /cheff|designer|rasta|sergio/i.test(character.name))
      ?? memory.characters[0];
    const remembered = input.voiceId
      ?? officialVoiceBinding(rememberedCharacter?.id)?.voiceId
      ?? officialVoiceIdForSpeaker(rememberedCharacter?.name)
      ?? rememberedCharacter?.voiceId
      ?? memory.voices.find((voice) => voice.voiceId)?.voiceId
      ?? null;
    const reuse = planVoiceReuse({
      message: input.message ?? "",
      spokenTextChanged: Boolean(input.text?.trim()),
      existingAudioAvailable: memory.voices.length > 0,
      rememberedVoiceId: input.voiceId ?? remembered,
    });
    if (reuse.reuseExistingAudio || input.confirmed !== true || !input.text?.trim()) {
      return {
        ok: true,
        capabilityId: "character_reuse",
        memory: { characters: memory.characters, voices: memory.voices },
        voiceId: reuse.voiceId,
        reuseExistingAudio: reuse.reuseExistingAudio,
        proposal: reuse.regenerateVoice,
        hc: reuse.hc,
        reply: reuse.replyNl,
        paidStarted: false,
        providerCalls: 0,
        hcConsumed: 0,
      };
    }
    const characterId = input.characterId || memory.characters[0]?.id;
    if (!characterId) return { ok: false, code: "CHARACTER_REQUIRED", reply: "Ik heb nog het bestaande personage nodig.", hcConsumed: 0 };
    const billed = await bill(input, "voice_generation", () => generateCharacterVoicePreview({
      characterId,
      ownerId: input.ownerId,
      sampleLine: input.text,
    }), (result) => "error" in result);
    if (!billed.ok) return { ...billed, paidStarted: false, hcConsumed: 0 };
    if ("error" in billed.result) return { ok: false, code: billed.result.error.code, reply: billed.result.error.message, hcConsumed: 0 };
    return {
      ok: true,
      capabilityId: "character_reuse",
      voiceId: reuse.voiceId,
      previewUrl: billed.result.audioUrl,
      reply: `Ik heb dezelfde stem ${reuse.voiceId ?? ""} gebruikt voor de nieuwe tekst.`.trim(),
      paidStarted: billed.result.cacheHit !== true,
      providerCalls: billed.result.cacheHit ? 0 : 1,
      hcConsumed: billed.result.cacheHit ? 0 : billed.hcConsumed,
    };
  }

  if (capability.id === "prompt_improvement") {
    const improved = improveCustomerPrompt(input.prompt || input.message || "");
    return { ok: true, capabilityId: capability.id, ...improved, reply: improved.replyNl, paidStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  if (capability.id === "voice_suggestion") {
    const suggested = suggestVoices(input.message ?? "");
    return { ok: true, capabilityId: capability.id, ...suggested, reply: suggested.replyNl, paidStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  if (capability.id === "music_suggestion") {
    const catalog = listPublicFreeMusicCatalog(input.ownerId).map((track) => ({
      id: track.id,
      title: track.title,
      category: track.category,
    }));
    const owned = catalog.length
      ? catalog
      : (await listLibraryAssetsForOwner({ ownerId: input.ownerId, family: "music", limit: 20 })).items.map((asset) => ({
        id: asset.id,
        title: asset.title,
        category: asset.family,
      }));
    const suggested = suggestMusic(input.message ?? "", owned);
    return { ok: true, capabilityId: capability.id, ...suggested, reply: suggested.replyNl, paidStarted: false, providerCalls: 0, hcConsumed: 0 };
  }

  if (capability.id === "project_memory" || capability.id === "playback_download" || capability.id === "publish_mp4_export") {
    const memory = capability.id === "project_memory" ? await loadDirectorMemory(input.ownerId) : null;
    const assetId = input.assetIds?.[0];
    const previewUrl = assetId ? await ownedUrl(input.ownerId, assetId) : null;
    return {
      ok: true,
      capabilityId: capability.id,
      memory,
      previewUrl,
      downloadUrl: previewUrl ? `${previewUrl}?download=1` : null,
      reply: previewUrl
        ? "Je kunt het resultaat hier bekijken en downloaden. Dit blijft 0 HC."
        : "Ik heb je projectgeheugen geladen. Er is niets afgeschreven.",
      paidStarted: false,
      providerCalls: 0,
      hcConsumed: 0,
    };
  }

  if (capability.id === "voice_library_preview") {
    const voiceId = input.voiceId?.trim();
    if (!voiceId) return { ok: false, code: "VOICE_ID_REQUIRED", reply: "Ik heb nog een bestaande stem nodig.", paidStarted: false, hcConsumed: 0 };
    return {
      ok: true,
      capabilityId: capability.id,
      previewUrl: `/api/studio/voice-library/preview?voiceId=${encodeURIComponent(voiceId)}`,
      reply: "Dit is een bestaand stemvoorbeeld. Er is geen nieuwe stem gemaakt.",
      paidStarted: false,
      providerCalls: 0,
      hcConsumed: 0,
    };
  }

  if (capability.id === "publish_poster_export") {
    const assetId = input.assetIds?.[0];
    if (!assetId) return { ok: false, code: "IMAGE_REQUIRED", reply: "Ik heb nog een afbeelding nodig.", hcConsumed: 0 };
    const url = await ownedUrl(input.ownerId, assetId);
    if (!url) return { ok: false, code: "ASSET_NOT_OWNED", hcConsumed: 0 };
    const project = createPosterProject({ name: "Studio poster", imageUrl: url });
    return {
      ok: true,
      capabilityId: capability.id,
      projectId: project.id,
      previewUrl: url,
      downloadUrl: `${url}?download=1`,
      reply: "De poster staat klaar in dit gesprek. Dit blijft 0 HC.",
      paidStarted: false,
      providerCalls: 0,
      hcConsumed: 0,
    };
  }

  if (capability.id === "publish_photo_story" || capability.id === "publish_slideshow" || capability.id === "publish_voice_message") {
    const urls: string[] = [];
    for (const assetId of input.assetIds ?? []) {
      const url = await ownedDataUrl(input.ownerId, assetId);
      if (!url) return { ok: false, code: "ASSET_NOT_OWNED", hcConsumed: 0 };
      urls.push(url);
    }
    if (capability.id === "publish_photo_story" && urls.length < 1) {
      return { ok: false, code: "IMAGE_REQUIRED", reply: "Ik heb nog een afbeelding nodig.", hcConsumed: 0 };
    }
    if (capability.id === "publish_slideshow" && urls.length < 2) {
      return { ok: false, code: "IMAGES_REQUIRED", reply: "Ik heb minstens twee afbeeldingen nodig.", hcConsumed: 0 };
    }
    let audioUrl: string | null = null;
    if (input.audioAssetId) {
      const owned = await readOwnedChatMediaBytes(input.ownerId, input.audioAssetId);
      if (!owned) return { ok: false, code: "ASSET_NOT_OWNED", hcConsumed: 0 };
      const dir = path.join(os.tmpdir(), "hc-chat-publish", input.ownerId);
      await mkdir(dir, { recursive: true });
      audioUrl = path.join(dir, `${input.audioAssetId}.bin`);
      await writeFile(audioUrl, owned.bytes);
    }
    if (capability.id === "publish_voice_message" && !audioUrl) {
      return { ok: false, code: "AUDIO_REQUIRED", reply: "Ik heb nog een audiobestand nodig.", hcConsumed: 0 };
    }
    const project = capability.id === "publish_photo_story"
      ? createPhotoStoryProject({ name: "Photo story", imageUrl: urls[0]! })
      : capability.id === "publish_slideshow"
        ? createSlideshowProject({ name: "Slideshow", imageUrls: urls })
        : createVoiceMessageProject({ name: "Voice message", audioUrl: audioUrl!, coverImageUrl: urls[0] });
    const gated = await withStudioCreditGate({
      storage: { kind: "none" },
      user: userOf(input),
      actionType: capability.priceAction,
      projectId: project.id,
      execute: () => exportPublishProjectVideo(project),
      isFailure: (result) => !result.ok,
    });
    if (!("ok" in gated)) {
      return { ok: false, code: "EXPORT_BLOCKED", paidStarted: false, hcConsumed: 0 };
    }
    if (!gated.result.ok) {
      return { ok: false, code: "EXPORT_FAILED", reply: gated.result.error, hcConsumed: 0 };
    }
    const stored = await persistPublishExportAndRegister({
      ownerId: input.ownerId,
      createdBy: input.ownerId,
      project,
      outputPath: gated.result.outputPath,
      format: capability.id,
    });
    return {
      ok: true,
      capabilityId: capability.id,
      previewUrl: stored.exportUrl,
      downloadUrl: stored.exportUrl,
      reply: "De export staat klaar in dit gesprek. Dit blijft 0 HC.",
      paidStarted: false,
      providerCalls: 0,
      hcConsumed: 0,
    };
  }

  if (capability.id === "world_generation") {
    const worldPrompt = (input.prompt || input.message || "").trim();
    if (!worldPrompt) return { ok: false, code: "PROMPT_REQUIRED", reply: "Ik heb nog een omschrijving nodig.", hcConsumed: 0 };
    const billed = await bill(input, "world_generation", () => generateOwnedImage(input, "world", worldPrompt), (result) => !result.referenceImageUrl);
    if (!billed.ok) return { ...billed, paidStarted: false, providerCalls: 0, hcConsumed: 0 };
    const created = await createStudioWorldProfile(userOf(input), {
      name: worldPrompt.slice(0, 80),
      description: worldPrompt,
    });
    if ("error" in created) return { ok: false, code: created.error.code, reply: created.error.message, hcConsumed: billed.hcConsumed };
    return {
      ok: true,
      capabilityId: capability.id,
      world: created.world,
      previewUrl: billed.result.referenceImageUrl,
      reply: `Wereldprofiel ${created.world.name} staat in dit gesprek.`,
      paidStarted: true,
      providerCalls: 1,
      hcConsumed: billed.hcConsumed,
    };
  }

  const prompt = (input.prompt || input.message || "").trim();

  if (capability.id === "image_generation" || capability.id === "character_generation" || capability.id === "location_generation" || capability.id === "prop_generation") {
    if (!prompt) return { ok: false, code: "PROMPT_REQUIRED", reply: "Ik heb nog een omschrijving nodig.", hcConsumed: 0 };
    const kind: StudioAssetKind = capability.id === "character_generation" ? "character" : capability.id === "location_generation" ? "location" : "prop";
    const billed = await bill(input, capability.priceAction, () => generateOwnedImage(input, kind, prompt), (result) => !result.referenceImageUrl);
    if (!billed.ok) return { ...billed, paidStarted: false, providerCalls: 0, hcConsumed: 0 };
    let record: unknown = null;
    if (capability.id === "character_generation") {
      const eva = /\beva\b/i.test(prompt);
      const created = await createStudioCharacter(input.ownerId, {
        name: eva ? "Eva" : prompt.slice(0, 80),
        role: eva ? "human" : "mascot",
        description: prompt,
        referenceImageUrl: billed.result.referenceImageUrl,
        referenceStorageKey: billed.result.referenceStorageKey,
        voiceEnabled: eva,
        voiceLanguage: eva ? "nl" : undefined,
        voiceProfile: eva ? EVA_DUTCH_VOICE.voiceId : undefined,
        voiceLock: eva,
      });
      record = created;
      if (eva && !("error" in created)) {
        await updateStudioCharacter(created.character.id, { id: input.ownerId, role: userOf(input).role }, {
          voiceEnabled: true,
          voiceLanguage: "nl",
          voiceProfile: EVA_DUTCH_VOICE.voiceId,
          voiceLock: true,
        });
      }
    } else if (capability.id === "location_generation") {
      record = await createStudioLocation(input.ownerId, {
        name: prompt.slice(0, 80),
        category: "other",
        description: prompt,
        referenceImageUrl: billed.result.referenceImageUrl,
        referenceStorageKey: billed.result.referenceStorageKey,
      });
    } else if (capability.id === "prop_generation") {
      record = await createStudioProp(input.ownerId, {
        name: prompt.slice(0, 80),
        category: "other",
        description: prompt,
        referenceImageUrl: billed.result.referenceImageUrl,
        referenceStorageKey: billed.result.referenceStorageKey,
      });
    }
    return {
      ok: true,
      capabilityId: capability.id,
      previewUrl: billed.result.referenceImageUrl,
      downloadUrl: billed.result.referenceImageUrl,
      record,
      reply: "Het resultaat staat in dit gesprek.",
      paidStarted: true,
      providerCalls: 1,
      hcConsumed: billed.hcConsumed,
    };
  }

  if (capability.id === "fusion_render") {
    if (input.fusion) {
      const billed = await bill(input, "fusion_render", () => executeFusionWizardRender({ user: userOf(input), body: { ...input.fusion!, confirmed: true } }), (result) => !result.ok);
      if (!billed.ok) return { ...billed, paidStarted: false, hcConsumed: 0 };
      if (!billed.result.ok) return { ok: false, code: billed.result.code, reply: billed.result.message, hcConsumed: 0 };
      return {
        ok: true,
        capabilityId: capability.id,
        previewUrl: billed.result.resultUrl,
        reply: "De fusion staat in dit gesprek.",
        paidStarted: true,
        providerCalls: 1,
        hcConsumed: billed.hcConsumed,
      };
    }
    if ((input.assetIds?.length ?? 0) < 2) {
      return { ok: false, code: "IMAGES_REQUIRED", reply: "Ik heb minstens twee beelden nodig.", hcConsumed: 0 };
    }
    const billed = await bill(input, "fusion_render", () => generateOwnedImage(input, "prop", prompt || "Combineer deze beelden tot één compositie."), (result) => !result.referenceImageUrl);
    if (!billed.ok) return { ...billed, paidStarted: false, hcConsumed: 0 };
    return {
      ok: true,
      capabilityId: capability.id,
      previewUrl: billed.result.referenceImageUrl,
      reply: "De fusion staat in dit gesprek.",
      paidStarted: true,
      providerCalls: 1,
      hcConsumed: billed.hcConsumed,
    };
  }

  if (capability.id === "ocr_scan" || capability.id === "vision_analysis" || capability.id === "premium_vision_analysis" || capability.id === "ai_analysis") {
    const assetId = input.assetIds?.[0];
    if (!assetId) return { ok: false, code: "IMAGE_REQUIRED", reply: "Ik heb nog een afbeelding nodig.", hcConsumed: 0 };
    const url = await ownedDataUrl(input.ownerId, assetId);
    if (!url) return { ok: false, code: "ASSET_NOT_OWNED", hcConsumed: 0 };
    if (capability.id === "ocr_scan") {
      const billed = await bill(input, "ocr_scan", () => detectTextBlocksFromImageUrlWithTimeout(url, randomUUID(), { mode: "full" }));
      if (!billed.ok) return { ...billed, paidStarted: false, hcConsumed: 0 };
      const text = billed.result.blocks.map((block) => block.text).filter(Boolean).join(" ");
      return { ok: true, capabilityId: capability.id, text, reply: text || "Er is geen tekst gevonden.", paidStarted: true, providerCalls: 1, hcConsumed: billed.hcConsumed };
    }
    const apiKey = process.env.OPENAI_API_KEY?.trim() ?? "";
    if (!apiKey) return { ok: false, code: "PROVIDER_UNAVAILABLE", hcConsumed: 0 };
    const billed = await bill(input, capability.priceAction, () => analyzeAssetReferenceVisionWithOpenAi({
      imageUrl: url,
      sourceKind: "prop",
      sourceName: assetId,
      userDescription: prompt,
    }, apiKey));
    if (!billed.ok) return { ...billed, paidStarted: false, hcConsumed: 0 };
    return { ok: true, capabilityId: capability.id, analysis: billed.result, reply: "De beeldanalyse staat in dit gesprek.", paidStarted: true, providerCalls: 1, hcConsumed: billed.hcConsumed };
  }

  if (capability.id === "music_generation" || capability.id === "sfx_generation") {
    if (!prompt) return { ok: false, code: "PROMPT_REQUIRED", reply: "Ik heb nog een omschrijving nodig.", hcConsumed: 0 };
    const billed = await bill(
      input,
      capability.priceAction,
      () => capability.id === "music_generation"
        ? generateStudioMusicAsset({ ownerId: input.ownerId, prompt, genre: "cinematic", mood: "warm", durationSeconds: 15 })
        : generateStudioSfxAsset({ ownerId: input.ownerId, prompt, category: "cinematic" }),
      (result) => !result.ok,
    );
    if (!billed.ok) return { ...billed, paidStarted: false, hcConsumed: 0 };
    if (!billed.result.ok) return { ok: false, code: billed.result.code, reply: billed.result.error, hcConsumed: 0 };
    return {
      ok: true,
      capabilityId: capability.id,
      previewUrl: billed.result.asset.audioUrl,
      asset: billed.result.asset,
      reply: "Het audiobestand staat in dit gesprek.",
      paidStarted: billed.result.cacheHit !== true,
      providerCalls: billed.result.cacheHit ? 0 : 1,
      hcConsumed: billed.result.cacheHit ? 0 : billed.hcConsumed,
    };
  }

  if (capability.id === "voice_generation") {
    if (!input.characterId || !(input.text || prompt)) {
      return { ok: false, code: "VOICE_INPUT_REQUIRED", reply: "Ik heb nog een personage en gesproken tekst nodig.", hcConsumed: 0 };
    }
    const billed = await bill(input, "voice_generation", () => generateCharacterVoicePreview({
      characterId: input.characterId!,
      ownerId: input.ownerId,
      sampleLine: input.text || prompt,
    }), (result) => "error" in result);
    if (!billed.ok) return { ...billed, paidStarted: false, hcConsumed: 0 };
    if ("error" in billed.result) return { ok: false, code: billed.result.error.code, reply: billed.result.error.message, hcConsumed: 0 };
    return {
      ok: true,
      capabilityId: capability.id,
      previewUrl: billed.result.audioUrl,
      reply: "De stem staat in dit gesprek.",
      paidStarted: billed.result.cacheHit !== true,
      providerCalls: billed.result.cacheHit ? 0 : 1,
      hcConsumed: billed.result.cacheHit ? 0 : billed.hcConsumed,
    };
  }

  if (capability.id === "voice_clone") {
    if (input.consentConfirmed !== true) {
      return { ok: false, code: "CONSENT_REQUIRED", reply: "Stem klonen kan alleen met expliciete toestemming van de stemeigenaar.", paidStarted: false, hcConsumed: 0 };
    }
    if (!input.characterId || !input.audioAssetId) {
      return { ok: false, code: "CLONE_INPUT_REQUIRED", reply: "Ik heb een personage en een eigen stemsample nodig.", hcConsumed: 0 };
    }
    const owned = await readOwnedChatMediaBytes(input.ownerId, input.audioAssetId);
    if (!owned) return { ok: false, code: "ASSET_NOT_OWNED", hcConsumed: 0 };
    const billed = await bill(input, "voice_clone", () => cloneCharacterVoice({
      characterId: input.characterId!,
      viewer: userOf(input),
      sampleBuffer: owned.bytes,
      fileName: owned.title,
      mimeType: owned.mimeType,
      voiceName: (input.prompt || owned.title).slice(0, 80),
      consentConfirmed: true,
    }), (result) => "error" in result);
    if (!billed.ok) return { ...billed, paidStarted: false, hcConsumed: 0 };
    if ("error" in billed.result) return { ok: false, code: billed.result.error.code, reply: billed.result.error.message, hcConsumed: 0 };
    return {
      ok: true,
      capabilityId: capability.id,
      previewUrl: billed.result.data.previewAudioUrl,
      reply: "De gekloonde stem staat in dit gesprek.",
      paidStarted: true,
      providerCalls: 1,
      hcConsumed: billed.hcConsumed,
    };
  }

  if (capability.id === "transformation_session") {
    const assetId = input.assetIds?.[0];
    if (!assetId) return { ok: false, code: "IMAGE_REQUIRED", reply: "Ik heb nog een bronbeeld nodig.", hcConsumed: 0 };
    const url = await ownedDataUrl(input.ownerId, assetId);
    if (!url) return { ok: false, code: "ASSET_NOT_OWNED", hcConsumed: 0 };
    const billed = await bill(input, "transformation_session", () => segmentByPrompt({
      userId: input.ownerId,
      imageUrl: url,
      prompt: prompt || "hoofdobject",
      createCutout: true,
    }), (result) => !result.ok);
    if (!billed.ok) return { ...billed, paidStarted: false, hcConsumed: 0 };
    if (!billed.result.ok) return { ok: false, code: billed.result.code ?? "SEGMENT_FAILED", reply: billed.result.error, hcConsumed: 0 };
    return {
      ok: true,
      capabilityId: capability.id,
      previewUrl: billed.result.result.cutoutUrl ?? billed.result.result.maskUrl,
      reply: "De vrijstaande selectie staat in dit gesprek.",
      paidStarted: true,
      providerCalls: 1,
      hcConsumed: billed.hcConsumed,
    };
  }

  if (capability.id === "subtitle_transcription") {
    if (!input.projectId) return { ok: false, code: "PROJECT_REQUIRED", reply: "Ik heb nog het project nodig om ondertitels te maken.", hcConsumed: 0 };
    const billed = await bill(input, "subtitle_transcription", () => generateStoryboardTranscript({
      storyboardId: input.projectId!,
      viewer: userOf(input),
    }), (result) => "error" in result);
    if (!billed.ok) return { ...billed, paidStarted: false, hcConsumed: 0 };
    if ("error" in billed.result) return { ok: false, code: billed.result.error.code, reply: billed.result.error.message, hcConsumed: 0 };
    return {
      ok: true,
      capabilityId: capability.id,
      transcript: billed.result.data,
      reply: "De ondertitels staan in dit gesprek.",
      paidStarted: true,
      providerCalls: 1,
      hcConsumed: billed.hcConsumed,
    };
  }

  if (capability.id === "translation_export" || capability.id === "language_version_local") {
    const billed = capability.id === "translation_export"
      ? await bill(input, "translation_export", () => translateLanguageTextLayers({
        layers: [{ id: "chat", sourceText: prompt || input.message || "", translatedText: "", x: 0.1, y: 0.8 }],
        targetLanguage: /engels|english/.test((input.message ?? "").toLocaleLowerCase("nl")) ? "en" : "nl",
      }))
      : { ok: true as const, result: { layers: [{ sourceText: prompt || input.message || "", translatedText: prompt || input.message || "" }] }, hcConsumed: 0 };
    if (!billed.ok) return { ...billed, paidStarted: false, hcConsumed: 0 };
    return {
      ok: true,
      capabilityId: capability.id,
      translation: billed.result,
      reply: "De taalversie staat in dit gesprek.",
      paidStarted: capability.id === "translation_export",
      providerCalls: capability.id === "translation_export" ? 1 : 0,
      hcConsumed: billed.hcConsumed,
    };
  }

  if (capability.id === "text_layers_local") {
    if (input.message && parseLiveCaptionEdit(input.message)) {
      if (!input.projectId || !await readLiveProduction(input.ownerId, input.projectId)) {
        return { ok: false, code: "PROJECT_NOT_FOUND", reply: "Selecteer eerst je eigen afgeronde productie.", providerCalls: 0, hcConsumed: 0 };
      }
      if (!input.confirmed) {
        return { ok: true, capabilityId: capability.id, proposal: true, hc: 0, providerCalls: 0, hcConsumed: 0,
          reply: "Ik pas alleen de bestaande ondertiteling aan. De rest blijft staan. Kosten: 0 HC." };
      }
      if (!Number.isSafeInteger(input.sourceVersion) || (input.sourceVersion ?? 0) < 1) {
        return { ok: false, code: "CAPTION_VERSION_REQUIRED", reply: "Vraag de ondertitelwijziging opnieuw aan voor de huidige versie. Er is niets aangepast.", hcConsumed: 0 };
      }
      return enqueueLocalMontage(input.ownerId, input.projectId, { kind: "caption", sourceVersion: input.sourceVersion!, instruction: input.message });
    }
    return {
      ok: true,
      capabilityId: capability.id,
      text: prompt || input.message || "",
      reply: "De tekstlaag staat in dit gesprek. Dit blijft 0 HC.",
      paidStarted: false,
      providerCalls: 0,
      hcConsumed: 0,
    };
  }

  if (capability.id === "studio_live_production" || capability.id === "studio_orchestrator_production" || capability.id === "preset_production" || capability.id === "motion_render" || capability.id === "lipsync_talking_avatar" || capability.id === "storyboard_generation" || capability.id === "scene_generation") {
    if (input.confirmed !== true) {
      return {
        ok: true,
        capabilityId: capability.id,
        proposal: true,
        hc,
        reply: `${capability.descriptionNl} Verwachte kosten: ${hc ?? "volgens de productiestappen"} HC. Start pas na goedkeuring.`,
        paidStarted: false,
        providerCalls: 0,
        hcConsumed: 0,
      };
    }
    return startLiveFromChat(input, capability.id, capability.descriptionNl);
  }

  if (capability.id === "image_edit") {
    const source = input.assetIds?.[0] ? await ownedDataUrl(input.ownerId, input.assetIds[0]) : null;
    const billed = await bill(input, "image_edit", async () => {
      const generated = await generateImageBuffersFromPrompt({
        prompt: prompt || "Bewerk deze afbeelding",
        correlationId: randomUUID(),
        ownerId: input.ownerId,
        sourceImageUrl: source ?? undefined,
      });
      return uploadStudioAssetReferenceBuffers({
        ownerId: input.ownerId,
        kind: "prop",
        generationId: randomUUID().replace(/-/g, "").slice(0, 24),
        imageBuffer: generated.imageBuffer,
        thumbnailBuffer: generated.thumbnailBuffer,
        imageContentType: generated.contentType,
        thumbContentType: generated.contentType,
      });
    });
    if (!billed.ok) return { ...billed, paidStarted: false, hcConsumed: 0 };
    return {
      ok: true,
      capabilityId: capability.id,
      previewUrl: billed.result.referenceImageUrl,
      reply: "De bewerkte afbeelding staat in dit gesprek.",
      paidStarted: true,
      providerCalls: 1,
      hcConsumed: billed.hcConsumed,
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
