"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useLocale } from "@/i18n/client";
import { currentProposalMessages, customerThreadStorageKey, parseCustomerThread, STUDIO_CUSTOMER_THREAD_KEY } from "@/lib/studio-2-customer-intent";
import { STUDIO_FILM_CONCEPT_KEY } from "@/lib/studio-film-concept";
import { publicChatQuoteState, STUDIO_PUBLIC_CHAT_PROPOSAL } from "@/lib/studio-public-chat-handoff";
import { STUDIO_HOME_PICKS_KEY, type LibraryItem, type LibraryPick } from "@/lib/studio-2-library";
import type { CustomerProposal, ProposalCost, ProposalReference } from "@/lib/studio-2-customer-proposal";
import type { ChatPriceInsight } from "@/lib/studio-chat-price-insight";
import type { DirectorConversation } from "@/lib/studio-director-conversation";
import { applyTurnToDraft, interpretationRoute, planCustomerTurn } from "@/lib/studio-2-customer-ai";
import { planChatDirectorTurn, type ChatDirectorTurn } from "@/lib/studio-chat-director";
import { chatRepliesForTurns, christmasLogicAllowed, draftFromConversation, ensureProductionSessionId, filledTemplateHref, readActiveChatDraft, rememberActiveChatDraft, studioChatSessionKey, type ChatProductionDraft } from "@/lib/studio-chat-production-draft";
import { episode3ChristmasVisitChoices } from "@/lib/studio-live-clothing";
import { isEventSoundInstruction } from "@/lib/studio-event-sfx";
import { isMusicVolumeInstruction } from "@/lib/studio-music-intent";
import { isStyleInstruction } from "@/lib/studio-live-style-edit";
import { parseLiveCaptionEdit } from "@/lib/studio-live-caption-revision";
import { parseLiveTimelineEdit } from "@/lib/studio-live-timeline-edit";
import { emptyNoteHistory, noteRedo, noteRemember, noteUndo, readContinuityRequest, threadAfterRedo, threadAfterUndo, threadMatchingNote, type NoteHistory } from "@/lib/studio-2-continuity";
import { speechProjectById, workingAudioContext } from "@/lib/studio-2-speech-project";
import { performanceRevision, wireMeaningQuote } from "@/lib/studio-2-performance";
import { lampVisualChoice } from "@/lib/studio-2-lamp-visual";
import { lampReferencePlan } from "@/lib/studio-2-references";
import { parseCustomerMemory, STUDIO_CUSTOMER_MEMORY_KEY } from "@/lib/studio-2-customer-memory";
import { draftKey, emptyDraft, parseDraft, STUDIO_SELECTION_KEY, type CustomerDraft } from "@/lib/studio-2-customer-draft";
import { planLocalEdit } from "@/lib/studio-customer-edit";
import { MEASURED_CHARACTER_USD } from "@/lib/comedy-production-board";
import { lampStoryboard } from "@/lib/studio-2-lamp-storyboard";
import { LAMP_PREVIEW_BEATS, StoryboardPlayer } from "@/components/studio/storyboard-player";
import { LAMP_PRODUCTS, emptyLayout, type ProductLayout } from "@/lib/studio-2-product-placement";
import { lampOverlapTimeline, preliminaryShotBudget, recommendedLampBudget, recommendedLampOrders, SOUND_PREVIEW } from "@/lib/studio-2-lamp-orders";
import { collectedEffects, lampCoverage, openingPreview, plannedAudioClock, STILL_MISSING_EFFECTS } from "@/lib/studio-2-audio-plan";
import { LIVE_LOOK_ORDER_KEY } from "@/lib/studio-2-look-order";
import { useRouter } from "next/navigation";
import { StudioMusicCard } from "@/components/studio-2/studio-music-card";
import { StudioMusicPreview } from "@/components/studio-2/studio-music-preview";
import { readRememberedMusic, rememberMusicConceptId, rememberSelectedMusic, type SelectedMusic } from "@/lib/studio-selected-music";
import type { MusicStoryboard } from "@/lib/studio-music-storyboard";
import type { MusicConceptRecord } from "@/lib/studio-music-concept";
import { StudioMusicStoryboardPanel } from "@/components/studio-2/studio-music-storyboard-panel";
import { StudioChatAddMenu } from "@/components/studio-2/studio-chat-add-menu";
import { LibraryPicker } from "@/components/studio-2/library-view";
import { readChatMedia, requestsLocalMontage, requestsSemanticVideoAnalysis, writeChatMedia, type ChatMediaCard } from "@/lib/studio-chat-media";
import { runChatCapabilityTurn } from "@/lib/studio-chat-capability-client";
import { localMontageSupportsRequest, type OwnedMontageRequest } from "@/lib/studio-owned-montage";
import { LocalMontageProgress } from "../local-montage-progress";
import type { LocalMontageJobStatus } from "@/lib/studio-local-montage-status";
import { latestStyleConversionRequest, styleConversionTargets } from "@/lib/studio-character-production-lock";
import { studioChatFailureCopy } from "@/lib/studio-chat-turn";
import { uploadStudioLibraryMedia } from "@/lib/studio-chat-upload";
import { customerLibraryMediaUrl } from "@/lib/studio-media-classification";
import { presetChoiceSummary, readPresetChoiceAnswers, readPresetChoices, studioPresetRecipe, unmatchedPresetChoice } from "@/lib/studio-preset-recipe";
import { presetActionReliabilityNote, selectedPresetAction } from "@/lib/studio-preset-actions";
import { readPresetChatId } from "@/lib/studio-preset-chat-handoff";
import { studioLibraryThumbUrl } from "@/lib/studio-library-thumb";

const MIX_LABELS: Record<string, string> = {
  "complete-v4": "Versie 4, volledige montage",
  "complete-v3": "Versie 3, volledige montage",
  "music-v4": "Alleen de muziek van versie 4",
  "complete-v2": "Versie 2, volledige montage",
  "music-v3": "Alleen de muziek van versie 3",
  complete: "Vorige volledige montage",
  dialogue: "Alleen gesprekken",
  effects: "Gesprekken met geluidseffecten",
  "effects-clean": "Alleen geluidseffecten, zonder gesprek",
  "complete-v71": "Versie 7.1, herstelde montage",
  "dialogue-v71": "Alleen de herstelde gesprekken",
  "music-v71": "Alleen de muziek van versie 7.1",
  "effects-v71": "Alleen de zuivere effecten van versie 7.1",
  "ambience-v71": "Alleen de omgeving van versie 7.1",
  opening: "Opening",
  brand: "Afsluiting",
  "previous-complete": "Vorige volledige montage",
  "heels-only": "Alleen de naderende hakken",
  "opening-heels": "Opening met hoorbare hakken",
  "opening-compare": "Oude en nieuwe opening",
  "opening-phone": "Opening via een telefoonluidspreker",
  "phone-v2": "Nieuwe montage via een telefoonluidspreker",
  "punchline-v2": "Punchline met gesproken merkafsluiting",
  "music-v2": "Alleen de muziek",
  "atelier-transition": "Overgang naar het atelier",
};

type PlanResponse = {
  livePriceHc?: number | null;
  productQuoteHash?: string;
  photoMotionQuote?: { hash: string; reference: { kind: "image" | "character"; id: string; role?: string; segment?: number } } | null;
  preset?: { id: string; title: string; orderable: boolean; comingSoon: boolean; checkoutHc: number | null; seconds?: number | null; recipe?: { questions: Array<{ id: string; nl: string; en: string; choices: Array<{ id: string; nl: string; en: string }> }> } | null } | null;
  chatTurn?: { kind: string; reply: string; readyForProposal: boolean } | null;
  executionUnavailable?: string | null;
  localMontage?: OwnedMontageRequest | null;
  ok: boolean;
  proposal: CustomerProposal;
  insight?: ChatPriceInsight;
  conversation?: DirectorConversation;
  director?: ChatDirectorTurn;
  memory?: { characters: Array<{ id: string; name: string }> } | null;
  variantTurn?: {
    replyNl: string;
    variants: Array<{ id: string; name: string; portraitUrl: string; approval: string; style: string }>;
    selected: { id: string; name: string; portraitUrl: string } | null;
    clothingReference?: { id: string; name: string; portraitUrl: string } | null;
    targetedEdit?: boolean;
    approveCanonical?: boolean;
    reviewPlates?: boolean;
    keep: string[];
    change: string[];
    hc: number | null;
    paidGenerationStarted: false;
  } | null;
  availableHc?: number | null;
  musicStoryboard?: MusicStoryboard | null;
  runPlan?: {
    kind: string;
    simulationReady: boolean;
    quoteHash: string;
    commercialBlocked: boolean;
    blockReason: string;
    payloads: Array<{ provider: string; endpoint: string; model: string; shotId: string; action: string; sent: false }>;
    shots: Array<{ id: string; seconds: number; speaker: string | null; speech: string | null; camera: string; motion: string; lipsync: string; providerCost: string; customerPrice: string }>;
    musicVolume: number;
    executable: false;
    providerCalls: 0;
    hcReserved: 0;
    hcConsumed: 0;
  };
  rejected: ProposalReference[];
  loginRequired?: boolean;
  providerCalls: number;
  hcReserved: number;
  hcConsumed: number;
};

let threadKey = "";
let threadCache: string[] = [];

function archiveMixedThread(): void {
  const legacy = window.sessionStorage.getItem(STUDIO_CUSTOMER_THREAD_KEY);
  if (!legacy) return;
  if (!window.sessionStorage.getItem(`${STUDIO_CUSTOMER_THREAD_KEY}:archive`)) {
    window.sessionStorage.setItem(`${STUDIO_CUSTOMER_THREAD_KEY}:archive`, legacy);
  }
  window.sessionStorage.removeItem(STUDIO_CUSTOMER_THREAD_KEY);
}

function readThread(): string[] {
  archiveMixedThread();
  const projectId = readProposalSelection()?.id ?? null;
  const raw = window.sessionStorage.getItem(customerThreadStorageKey(projectId)) ?? "";
  if (raw === threadKey) return threadCache;
  threadKey = raw;
  threadCache = parseCustomerThread(raw).map((entry) => entry.text);
  return threadCache;
}

function readPublicChatSource() {
  return `${window.location.pathname}${window.location.search}` === STUDIO_PUBLIC_CHAT_PROPOSAL;
}

function scopedRepliesKey() {
  return studioChatSessionKey("hc-studio-chat-replies", readProposalSelection()?.id);
}

function writeThread(messages: string[]) {
  const projectId = readProposalSelection()?.id ?? null;
  const current = parseCustomerThread(window.sessionStorage.getItem(customerThreadStorageKey(projectId)));
  const next = messages.map((text, index) => current[index]?.text === text ? current[index] : { id: `msg-${index}-${text.length}`, text });
  window.sessionStorage.setItem(customerThreadStorageKey(projectId), JSON.stringify(next));
  threadKey = "";
  window.dispatchEvent(new Event("hc-studio-customer-thread"));
}

let proposalSelectionRaw: string | null = null;
let proposalSelectionCache: StoredSelection | null = null;

function readProposalSelection(): StoredSelection | null {
  const raw = window.sessionStorage.getItem(STUDIO_SELECTION_KEY);
  if (raw === proposalSelectionRaw) return proposalSelectionCache;
  proposalSelectionRaw = raw;
  if (!raw) {
    proposalSelectionCache = null;
    return proposalSelectionCache;
  }
  try {
    proposalSelectionCache = JSON.parse(raw) as StoredSelection;
  } catch {
    proposalSelectionCache = null;
  }
  return proposalSelectionCache;
}

const EMPTY_PICKS: LibraryPick[] = [];
const EMPTY_MESSAGES: string[] = [];
let picksRaw = "";
let picksCache: LibraryPick[] = EMPTY_PICKS;

let directorRaw = "";
let directorCache: ChatDirectorTurn | null = null;

function subscribeDirector(onStoreChange: () => void) {
  window.addEventListener("hc-chat-director", onStoreChange);
  window.addEventListener("hc-studio-customer-thread", onStoreChange);
  window.addEventListener("hc-studio-home-prompt", onStoreChange);
  return () => {
    window.removeEventListener("hc-chat-director", onStoreChange);
    window.removeEventListener("hc-studio-customer-thread", onStoreChange);
    window.removeEventListener("hc-studio-home-prompt", onStoreChange);
  };
}

function readDirector(): ChatDirectorTurn | null {
  const stored = readProposalSelection() ? window.sessionStorage.getItem("hc-chat-director") ?? "" : "";
  const first = readThread()[0] ?? "";
  const raw = `${stored}\n${first}`;
  if (raw === directorRaw) return directorCache;
  directorRaw = raw;
  if (stored) {
    try {
      directorCache = JSON.parse(stored) as ChatDirectorTurn;
      return directorCache;
    } catch {
      directorCache = null;
    }
  }
  directorCache = first ? planChatDirectorTurn({ message: first, earlier: readThread().slice(0, -1) }) : null;
  return directorCache;
}

function readPicks(): LibraryPick[] {
  const raw = window.sessionStorage.getItem(STUDIO_HOME_PICKS_KEY) ?? "";
  if (raw === picksRaw) return picksCache;
  picksRaw = raw;
  if (!raw) {
    picksCache = EMPTY_PICKS;
    return picksCache;
  }
  try {
    const parsed = JSON.parse(raw) as LibraryPick[];
    picksCache = Array.isArray(parsed) ? parsed : EMPTY_PICKS;
  } catch {
    picksCache = EMPTY_PICKS;
  }
  return picksCache;
}

function photoMotionPhaseLabel(phase: string | undefined, en: boolean): string {
  if (phase === "prepare") return en ? "Preparing the scene picture." : "Beeldvoorbereiding.";
  if (phase === "video") return en ? "Generating the video." : "Video genereren.";
  if (phase === "audio") return en ? "Adding audio." : "Audio toevoegen.";
  if (phase === "montage") return en ? "Finishing the edit." : "Eindmontage.";
  if (phase === "ready") return en ? "Ready." : "Gereed.";
  return en ? "Order received." : "Bestelling ontvangen.";
}

function costLine(line: ProposalCost, en: boolean): string {
  if (line.action === "product_commercial_24s") return en ? `Four scenes including photo preparation, quality checks and editing · ${line.hc} HC` : `Vier scènes inclusief fotovoorbereiding, beeldcontrole en montage · ${line.hc} HC`;
  if (line.action === "product_commercial_music") return en ? `Instrumental music · ${line.hc} HC` : `Instrumentale muziek · ${line.hc} HC`;
  if (line.action === "image_edit") {
    return en ? "Picture edit. No approved customer price yet." : "Beeldbewerking. Nog geen goedgekeurde klantprijs.";
  }
  if (line.status === "reuse") return en ? "Existing material. Nothing new is ordered." : "Bestaand materiaal. Er wordt niets nieuws besteld.";
  if (line.status === "local") return en ? "Local edit on the timeline. 0 HC." : "Lokale bewerking op de tijdlijn. 0 HC.";
  if (line.action === "voice_generation") return en ? `Spoken voice-over. ${line.hc ?? 0} HC, not reserved.` : `Ingesproken voice-over. ${line.hc ?? 0} HC, nog niet gereserveerd.`;
  if (line.action === "motion_render_5s_720p_turbo") return en ? `New motion, planned at the existing catalog rate. ${line.hc ?? 0} HC, not reserved.` : `Nieuwe beweging, gepland tegen het bestaande catalogustarief. ${line.hc ?? 0} HC, nog niet gereserveerd.`;
  if (line.action === "image_generation") return en ? `Scene picture preparation. ${line.hc ?? 0} HC, not reserved.` : `Beeldvoorbereiding van de scène. ${line.hc ?? 0} HC, nog niet gereserveerd.`;
  if (line.action === "motion_render_8s_1080p_turbo") return en ? `Complete 8-second 1080p video. ${line.hc ?? 0} HC, not reserved.` : `Complete video van 8 seconden in 1080p. ${line.hc ?? 0} HC, nog niet gereserveerd.`;
  if (line.action === "sfx_generation") return en ? `Matching ambience. ${line.hc ?? 0} HC, not reserved.` : `Passend omgevingsgeluid. ${line.hc ?? 0} HC, nog niet gereserveerd.`;
  if (line.action === "montage_local") return en ? "Final edit. 0 HC." : "Eindmontage. 0 HC.";
  if (line.action === "vidu_q3_turbo_1080p_5s") {
    if (line.status === "priced") return en ? `New 1080p motion. ${line.hc ?? 0} HC, not reserved.` : `Nieuwe 1080p-beweging. ${line.hc ?? 0} HC, nog niet gereserveerd.`;
    return en ? "New 1080p motion. No live customer price yet. The 80 HC rate is only for 5 seconds at 720p." : "Nieuwe 1080p-beweging. Nog geen live klantprijs. De 80 HC hoort bij 5 seconden 720p.";
  }
  if (line.action === "vidu_lipsync_one_face") {
    if (line.status === "priced") return en ? `Lip-sync. ${line.hc ?? 0} HC, not reserved.` : `Lipsync. ${line.hc ?? 0} HC, nog niet gereserveerd.`;
    return en ? "Lip-sync for one visible face. No live customer price yet." : "Lipsync voor één zichtbaar gezicht. Nog geen live klantprijs.";
  }
  if (line.action === "voice_clone") return en ? `Voice clone, only after you ask for it. Existing catalog ${line.hc ?? 0} HC, not reserved.` : `Stem klonen, alleen omdat je daar expliciet om vroeg. Bestaand catalogustarief ${line.hc ?? 0} HC, nog niet gereserveerd.`;
  return en ? `Production step. ${line.hc ?? 0} HC.` : `Productiestap. ${line.hc ?? 0} HC.`;
}

type StoredSelection = {
  id: string;
  title: string;
  versionId: string | null;
  versionNumber: number | null;
  separateAudio?: boolean;
  bakedText?: boolean;
};

export default function CustomerProposalPage() {
  const router = useRouter();
  const [locale] = useLocale();
  const en = locale === "en";
  const selection = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("hc-studio-selection", onStoreChange);
      return () => window.removeEventListener("hc-studio-selection", onStoreChange);
    },
    readProposalSelection,
    () => null,
  );
  const selectionKey = selection ? `${selection.id}:${selection.versionId ?? ""}` : "none";
  const [draftKeySeen, setDraftKeySeen] = useState("none");
  const [editDraft, setEditDraft] = useState<CustomerDraft>(emptyDraft());
  if (draftKeySeen !== selectionKey) {
    setDraftKeySeen(selectionKey);
    setEditDraft(selection
      ? parseDraft(window.sessionStorage.getItem(draftKey(selection.id, selection.versionId)), selection.id, selection.versionId, selection.versionNumber)
      : parseDraft(window.sessionStorage.getItem(draftKey(null, null, ensureProductionSessionId())), null, null, null));
  }
  const [rendering, setRendering] = useState(false);
  const [renderNote, setRenderNote] = useState("");
  const picks = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("hc-studio-home-picks", onStoreChange);
      return () => window.removeEventListener("hc-studio-home-picks", onStoreChange);
    },
    readPicks,
    () => EMPTY_PICKS,
  );
  const messages = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("hc-studio-customer-thread", onStoreChange);
      window.addEventListener("hc-studio-home-prompt", onStoreChange);
      return () => {
        window.removeEventListener("hc-studio-customer-thread", onStoreChange);
        window.removeEventListener("hc-studio-home-prompt", onStoreChange);
      };
    },
    readThread,
    () => EMPTY_MESSAGES,
  );
  const current = useMemo(() => selection ? currentProposalMessages(messages) : messages, [messages, selection]);
  const currentKey = current.join("\n");
  const fromPublicChat = useSyncExternalStore(() => () => undefined, readPublicChatSource, () => false);
  const storedDirector = useSyncExternalStore(subscribeDirector, readDirector, () => null);
  const [followUp, setFollowUp] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [studioReplies, setStudioReplies] = useState<string[]>([]);
  const [chatSaveError, setChatSaveError] = useState(false);
  const [retryChatSave, setRetryChatSave] = useState(0);
  const chatThreadRef = useRef<HTMLElement | null>(null);
  const [productLayout, setProductLayout] = useState<ProductLayout>(() => emptyLayout(LAMP_PRODUCTS));
  const [productNote, setProductNote] = useState("");
  const [chatMedia, setChatMedia] = useState<ChatMediaCard[]>([]);
  const [presetPick, setPresetPick] = useState<"clothing" | "venue" | null>(null);
  const [presetUploadNote, setPresetUploadNote] = useState("");
  const [mediaStorageKey, setMediaStorageKey] = useState("");
  const readyMediaKey = JSON.stringify(chatMedia.filter((item) => item.progress === 100));
  const readyMedia = useMemo(() => JSON.parse(readyMediaKey) as ChatMediaCard[], [readyMediaKey]);
  const [noteHistory, setNoteHistory] = useState<NoteHistory>(emptyNoteHistory);
  const [planResult, setPlan] = useState<PlanResponse | null>(null);
  const [quotedKey, setQuotedKey] = useState("");
  const presetId = useSyncExternalStore(() => () => undefined, () => new URLSearchParams(window.location.search).get("preset") || readPresetChatId(), () => null);
  const planKey = JSON.stringify([current, selection?.id, picks, readyMedia, presetId, en]);
  const plan = quotedKey === planKey ? planResult : null;
  const [variantEditPreview, setVariantEditPreview] = useState<string | null>(null);
  const [variantEditNote, setVariantEditNote] = useState("");
  const [reviewPlateUrls, setReviewPlateUrls] = useState<string[]>([]);
  const [planRefresh, setPlanRefresh] = useState(0);
  const [selectedMusic, setSelectedMusic] = useState<SelectedMusic | null>(null);
  const [savedConcept, setSavedConcept] = useState<MusicConceptRecord | null>(null);
  const [editedStoryboard, setEditedStoryboard] = useState<MusicStoryboard | null>(null);
  const [conceptProjectId, setConceptProjectId] = useState<string | null>(null);
  const [saveNote, setSaveNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [shieldedQuoteHc, setShieldedQuoteHc] = useState<number | null>(null);
  const [shieldedQuoteNote, setShieldedQuoteNote] = useState("");
  const [simulating, setSimulating] = useState(false);
  const [simulationNote, setSimulationNote] = useState("");
  const [chatVideoUrl, setChatVideoUrl] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return (JSON.parse(window.sessionStorage.getItem("hc-studio-chat-result") ?? "null") as { videoUrl?: string } | null)?.videoUrl ?? "";
    } catch {
      return "";
    }
  });
  const [chatPreviewUrls, setChatPreviewUrls] = useState<string[]>([]);
  const [pendingCapability, setPendingCapability] = useState<{ capabilityId: string; message: string; hc: number | null; projectId?: string | null; sourceVersion?: number; montage?: { assetIds: string[]; audioAssetIds: string[] } } | null>(null);
  const [montageJob, setMontageJob] = useState<LocalMontageJobStatus | null>(null);
  const [montageRefresh, setMontageRefresh] = useState(0);
  const [chatReviewHref, setChatReviewHref] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return (JSON.parse(window.sessionStorage.getItem("hc-studio-chat-result") ?? "null") as { reviewHref?: string } | null)?.reviewHref ?? "";
    } catch {
      return "";
    }
  });
  const [error, setError] = useState("");
  const [lookOrder, setLookOrder] = useState<{ expectedUsd: number; maximumUsd: number; ordered: boolean; providerCostUsd: number | null; plates: Array<{ name: string; change: string; referenceUrl: string; resultUrl?: string | null }> } | null>(null);
  const [orderNote, setOrderNote] = useState("");
  const [geminiNote, setGeminiNote] = useState("");
  const [geminiBusy, setGeminiBusy] = useState(false);
  const [plantBusy, setPlantBusy] = useState(false);
  const [plantNote, setPlantNote] = useState("");
  const [plantLocked, setPlantLocked] = useState(false);
  const plantLock = useRef(false);
  const [sceneBusy, setSceneBusy] = useState(false);
  const [sceneNote, setSceneNote] = useState("");
  const [sceneLocked, setSceneLocked] = useState(false);
  const sceneLock = useRef(false);
  const [repairBusy, setRepairBusy] = useState(false);
  const [repairNote, setRepairNote] = useState("");
  const [repairLocked, setRepairLocked] = useState(false);
  const repairLock = useRef(false);
  const [ordering, setOrdering] = useState(false);
  const [speechBusy, setSpeechBusy] = useState(false);
  const [speechNote, setSpeechNote] = useState("");
  const [speechReady, setSpeechReady] = useState<{ records: Array<{ lineId: string; speakerName: string; text: string; durationSeconds: number | null }>; mixes: string[]; revision: Array<{ lineId: string; speakerName: string; text: string; durationSeconds: number | null; status: string }>; performance: Array<{ lineId: string; speakerName: string; text: string; durationSeconds: number | null; status: string }>; wire: Array<{ lineId: string; speakerName: string; text: string; durationSeconds: number | null; status: string }> } | null>(null);
  const [activeLine, setActiveLine] = useState("hello");
  const [musicVolume, setMusicVolume] = useState(0.28);
  useEffect(() => {
    if (readPublicChatSource()) return;
    const key = studioChatSessionKey("hc-studio-chat-media", readProposalSelection()?.id);
    queueMicrotask(() => {
      setChatMedia(readChatMedia(window.sessionStorage, key));
      setMediaStorageKey(key);
    });
  }, []);
  useEffect(() => {
    if (mediaStorageKey) writeChatMedia(window.sessionStorage, mediaStorageKey, chatMedia);
  }, [mediaStorageKey, chatMedia]);
  useEffect(() => {
    // A resumed public idea is already in its own session-scoped thread.
    // Do not replace it with a previous project or the latest server draft.
    if (readPublicChatSource()) return;
    const seriesSelection = readProposalSelection()?.id === "local-episode-onder-de-lampen";
    if (seriesSelection) {
      void fetch("/api/studio/customer-speech-order?projectId=local-episode-onder-de-lampen", { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) return;
          const body = await response.json() as { records?: Array<{ lineId: string; speakerName: string; text: string; durationSeconds: number | null }>; mixes?: string[]; revision?: Array<{ lineId: string; speakerName: string; text: string; durationSeconds: number | null; status: string }>; performance?: Array<{ lineId: string; speakerName: string; text: string; durationSeconds: number | null; status: string }>; wire?: Array<{ lineId: string; speakerName: string; text: string; durationSeconds: number | null; status: string }> };
          if (body.records?.length) setSpeechReady({ records: body.records, mixes: body.mixes ?? [], revision: body.revision ?? [], performance: body.performance ?? [], wire: body.wire ?? [] });
        })
        .catch(() => undefined);
      void fetch("/api/studio/customer-image-order", { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) return;
          const body = await response.json() as { plates?: Array<{ name: string; change: string; referenceUrl: string; resultUrl?: string | null }>; expectedUsd?: number; maximumUsd?: number; ordered?: boolean; providerCostUsd?: number | null };
          if (!body.plates || body.expectedUsd == null || body.maximumUsd == null) return;
          setLookOrder({ plates: body.plates, expectedUsd: body.expectedUsd, maximumUsd: body.maximumUsd, ordered: body.ordered === true, providerCostUsd: typeof body.providerCostUsd === "number" ? body.providerCostUsd : null });
        })
        .catch(() => undefined);
    }
    const controller = new AbortController();
    const initialThread = readThread();
    const sessionId = ensureProductionSessionId();
    const stillCurrent = () => !controller.signal.aborted && sessionId === ensureProductionSessionId() && readThread() === initialThread;
    try {
      const storedReplies = JSON.parse(window.sessionStorage.getItem(scopedRepliesKey()) ?? "[]") as string[];
      if (Array.isArray(storedReplies) && storedReplies.length) {
        queueMicrotask(() => { if (stillCurrent()) setStudioReplies(storedReplies.filter((item) => typeof item === "string")); });
      }
    } catch {
      queueMicrotask(() => setStudioReplies([]));
    }
    try {
      const explicitProjectId = new URLSearchParams(window.location.search).get("projectId");
      const cached = readActiveChatDraft<ChatProductionDraft>();
      const stored = !explicitProjectId || explicitProjectId === cached?.projectId ? cached : null;
      if (stored?.studioReplies?.length) queueMicrotask(() => {
        if (stillCurrent() && !window.sessionStorage.getItem(scopedRepliesKey())) setStudioReplies(chatRepliesForTurns(stored));
      });
      if (stored?.projectId) queueMicrotask(() => setConceptProjectId(stored.projectId ?? null));
      if (stored?.conversation?.length && !initialThread.length) queueMicrotask(() => {
        if (stillCurrent()) writeThread(stored.conversation);
      });
      const resumeProjectId = explicitProjectId || stored?.projectId || "";
      if (resumeProjectId) queueMicrotask(() => setConceptProjectId(resumeProjectId));
      if (resumeProjectId && !stored && !initialThread.length) {
      const query = `?projectId=${encodeURIComponent(resumeProjectId)}`;
      void fetch(`/api/studio/customer-chat-draft${query}`, { signal: controller.signal, cache: "no-store" })
        .then((response) => response.json())
        .then((body: { draft?: ChatProductionDraft }) => {
          if (!body.draft || !stillCurrent()) return;
          rememberActiveChatDraft(body.draft);
          setStudioReplies(chatRepliesForTurns(body.draft));
          if (body.draft.conversation.length) writeThread(body.draft.conversation);
        })
        .catch(() => undefined);
      }
    } catch {
      // The proposal stays usable without a stored chat draft.
    }
    const saved = window.sessionStorage.getItem("hc-continuity-note");
    if (saved && readProposalSelection()?.id === "local-episode-onder-de-lampen") {
      const selectionNow = readProposalSelection();
      const cast = selectionNow?.id === "local-episode-onder-de-lampen"
        ? [{ name: "DESIGNER", kind: "woman" as const }, { name: "Rasta", kind: "man" as const }, { name: "CHEFF", kind: "mascot" as const }, { name: "Sergio", kind: "man" as const }]
        : [];
      const aligned = threadMatchingNote(readThread(), saved, (message, earlier) => readContinuityRequest(message, cast, earlier)?.summary ?? "");
      if (aligned.length !== readThread().length) writeThread(aligned);
      queueMicrotask(() => {
        setProductNote(saved);
        setNoteHistory(noteRemember(emptyNoteHistory(), saved, aligned.at(-1) ?? ""));
      });
    }
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (selection || fromPublicChat || !messages.length) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("musicConcept")) return;
    const previous = readActiveChatDraft<ChatProductionDraft>();
    const explicit = params.get("projectId");
    const scoped = !explicit || explicit === previous?.projectId ? previous : null;
    if (scoped?.repliesByTurn && JSON.stringify(scoped.conversation) === JSON.stringify(messages)) return;
    const controller = new AbortController();
    const sessionId = ensureProductionSessionId();
    const stillCurrent = () => !controller.signal.aborted && ensureProductionSessionId() === sessionId;
    queueMicrotask(() => {
      if (!stillCurrent()) return;
      setChatBusy(true);
      setChatSaveError(false);
      void fetch("/api/studio/customer-chat-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          messages,
          projectId: explicit || scoped?.projectId || undefined,
          sessionId,
          title: messages[0]?.split("\n")[0]?.slice(0, 100),
          locale: en ? "en" : "nl",
          live: true,
          proposalOnly: true,
        }),
      }).then(async (response) => {
        if (!response.ok) throw new Error("CHAT_SAVE");
        const { draft } = await response.json() as { draft?: ChatProductionDraft };
        if (!draft?.projectId) throw new Error("CHAT_SAVE");
        if (!stillCurrent()) return;
        const replies = chatRepliesForTurns(draft);
        rememberActiveChatDraft(draft);
        window.sessionStorage.setItem(scopedRepliesKey(), JSON.stringify(replies));
        setStudioReplies(replies);
        setConceptProjectId(draft.projectId);
      }).catch(() => {
        if (stillCurrent()) setChatSaveError(true);
      }).finally(() => {
        if (stillCurrent()) setChatBusy(false);
      });
    });
    return () => controller.abort();
  }, [en, fromPublicChat, messages, retryChatSave, selection]);

  useEffect(() => {
    const thread = chatThreadRef.current;
    if (thread) thread.scrollTop = thread.scrollHeight;
  }, [messages, studioReplies]);

  async function confirmPerformance(message: string) {
    if (speechBusy || !selection) return;
    setSpeechBusy(true);
    setSpeechNote("");
    try {
      const response = await fetch("/api/studio/customer-speech-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmed: true, revisionId: "audio-v3", projectId: selection.id, message }),
      });
      const body = await response.json() as { sent?: boolean; providerCalls?: number; message?: string };
      setSpeechNote(body.sent
        ? "De drie correcties zijn opgenomen."
        : body.message || "Er is niets besteld.");
    } catch {
      setSpeechNote("De bevestiging is niet verzonden. Er is niets besteld.");
    } finally {
      setSpeechBusy(false);
    }
  }

  async function confirmSpeech() {
    if (speechBusy) return;
    setSpeechBusy(true);
    setSpeechNote("");
    try {
      const response = await fetch("/api/studio/customer-speech-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmed: true, projectId: "local-episode-onder-de-lampen" }),
      });
      const body = await response.json() as { orderStatus?: string; costUsd?: number; code?: string };
      setSpeechNote(body.orderStatus === "COMPLETED"
        ? "De stemmen zijn opgenomen."
        : `Status ${body.orderStatus ?? body.code ?? "onbekend"}. Er is niets opnieuw geprobeerd.`);
      if (body.orderStatus === "COMPLETED") {
        const ready = await fetch("/api/studio/customer-speech-order?projectId=local-episode-onder-de-lampen", { cache: "no-store" });
        if (ready.ok) {
          const audio = await ready.json() as { records?: Array<{ lineId: string; speakerName: string; text: string; durationSeconds: number | null }>; mixes?: string[]; revision?: Array<{ lineId: string; speakerName: string; text: string; durationSeconds: number | null; status: string }>; performance?: Array<{ lineId: string; speakerName: string; text: string; durationSeconds: number | null; status: string }>; wire?: Array<{ lineId: string; speakerName: string; text: string; durationSeconds: number | null; status: string }> };
          if (audio.records?.length) setSpeechReady({ records: audio.records, mixes: audio.mixes ?? [], revision: audio.revision ?? [], performance: audio.performance ?? [], wire: audio.wire ?? [] });
        }
      }
    } catch {
      setSpeechNote("De bevestiging is niet verzonden.");
    } finally {
      setSpeechBusy(false);
    }
  }

  async function confirmGeminiHair() {
    if (geminiBusy || !selection) return;
    setGeminiBusy(true);
    setGeminiNote("");
    try {
      const response = await fetch("/api/studio/gemini-edit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          confirmed: true,
          projectId: selection.id,
          message: noteHistory.messageCurrent,
        }),
      });
      const body = await response.json() as { duplicate?: boolean; ok?: boolean; code?: string; calculatedUsd?: number | null; processingMs?: number };
      if (body.duplicate) setGeminiNote("Deze proef was al uitgevoerd. Er is niet nog een keer besteld.");
      else if (body.ok) setGeminiNote(`De proef is uitgevoerd in ${Math.round((body.processingMs ?? 0) / 100) / 10} seconden. Berekende kosten ${body.calculatedUsd == null ? "volgen uit de usage" : `$${body.calculatedUsd.toFixed(4)}`}.`);
      else setGeminiNote(`De proef is gestopt (${body.code ?? "onbekend"}). Er is geen tweede poging gedaan.`);
    } catch {
      setGeminiNote("De proef is niet bevestigd. Er is geen tweede poging gedaan.");
    } finally {
      setGeminiBusy(false);
    }
  }

  useEffect(() => {
    void fetch("/api/studio/gemini-plant?file=record.json", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const body = await response.json() as { status?: string; processingMs?: number };
        if (body.status !== "COMPLETED" && body.status !== "RUNNING" && body.status !== "UNCLEAR") return;
        plantLock.current = true;
        setPlantLocked(true);
        if (body.status === "COMPLETED") {
          const seconds = body.processingMs ? ` in ${Math.round(body.processingMs / 100) / 10} seconden` : "";
          setPlantNote(`De plantenlaag is al gemaakt${seconds}. Er wordt niet opnieuw besteld.`);
        }
      })
      .catch(() => undefined);
    void fetch("/api/studio/gemini-scene?file=record.json", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const body = await response.json() as { status?: string };
        if (!body.status) return;
        sceneLock.current = true;
        setSceneLocked(true);
        if (body.status === "COMPLETED") setSceneNote("De nieuwe opening is al gemaakt. Er wordt niet opnieuw besteld.");
      })
      .catch(() => undefined);
    void fetch("/api/studio/gemini-opening?file=record.json", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const body = await response.json() as { status?: string };
        if (!body.status) return;
        repairLock.current = true;
        setRepairLocked(true);
        if (body.status === "COMPLETED") setRepairNote("Deze opening is al gemaakt. Er wordt niet opnieuw besteld.");
      })
      .catch(() => undefined);
  }, []);

  async function confirmPlants() {
    if (plantLock.current || plantBusy || !selection) return;
    plantLock.current = true;
    setPlantLocked(true);
    setPlantBusy(true);
    setPlantNote("");
    try {
      const response = await fetch("/api/studio/gemini-plant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmed: true, projectId: selection.id, message: noteHistory.messageCurrent }),
      });
      const body = await response.json() as { duplicate?: boolean; ok?: boolean; code?: string; calculatedUsd?: number | null; processingMs?: number };
      if (body.duplicate) setPlantNote("Deze plantenlaag was al gemaakt. Er is niet nog een keer besteld.");
      else if (body.ok) setPlantNote(`De plantenlaag is gemaakt in ${Math.round((body.processingMs ?? 0) / 100) / 10} seconden. Berekende kosten ${body.calculatedUsd == null ? "volgen uit de usage" : `$${body.calculatedUsd.toFixed(4)}`}.`);
      else setPlantNote(`De aanvraag is gestopt (${body.code ?? "onbekend"}). Er is geen tweede poging gedaan.`);
    } catch {
      setPlantNote("De aanvraag is niet verzonden. Er is geen tweede poging gedaan.");
    } finally {
      setPlantBusy(false);
    }
  }

  async function confirmRepair() {
    if (repairLock.current || repairBusy || !selection) return;
    repairLock.current = true;
    setRepairLocked(true);
    setRepairBusy(true);
    setRepairNote("");
    try {
      const response = await fetch("/api/studio/gemini-opening", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmed: true, projectId: selection.id, message: noteHistory.messageCurrent }),
      });
      const body = await response.json() as { duplicate?: boolean; ok?: boolean; code?: string; calculatedUsd?: number | null; processingMs?: number };
      if (body.duplicate) setRepairNote("Deze opening was al gemaakt. Er is niet nog een keer besteld.");
      else if (body.ok) setRepairNote(`De opening is gemaakt in ${Math.round((body.processingMs ?? 0) / 100) / 10} seconden. Berekende kosten ${body.calculatedUsd == null ? "volgen uit de usage" : `$${body.calculatedUsd.toFixed(4)}`}.`);
      else setRepairNote(`De aanvraag is gestopt (${body.code ?? "onbekend"}). Er is geen tweede poging gedaan.`);
    } catch {
      setRepairNote("De aanvraag is niet verzonden. Er is geen tweede poging gedaan.");
    } finally {
      setRepairBusy(false);
    }
  }

  async function confirmScene() {
    if (sceneLock.current || sceneBusy || !selection) return;
    sceneLock.current = true;
    setSceneLocked(true);
    setSceneBusy(true);
    setSceneNote("");
    try {
      const response = await fetch("/api/studio/gemini-scene", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmed: true, projectId: selection.id, message: noteHistory.messageCurrent }),
      });
      const body = await response.json() as { duplicate?: boolean; ok?: boolean; code?: string; calculatedUsd?: number | null; processingMs?: number };
      if (body.duplicate) setSceneNote("Deze opening was al gemaakt. Er is niet nog een keer besteld.");
      else if (body.ok) setSceneNote(`De opening is gemaakt in ${Math.round((body.processingMs ?? 0) / 100) / 10} seconden. Berekende kosten ${body.calculatedUsd == null ? "volgen uit de usage" : `$${body.calculatedUsd.toFixed(4)}`}.`);
      else setSceneNote(`De aanvraag is gestopt (${body.code ?? "onbekend"}). Er is geen tweede poging gedaan.`);
    } catch {
      setSceneNote("De aanvraag is niet verzonden. Er is geen tweede poging gedaan.");
    } finally {
      setSceneBusy(false);
    }
  }

  async function confirmLookOrder() {
    if (ordering) return;
    setOrdering(true);
    setOrderNote("");
    try {
      const response = await fetch("/api/studio/customer-image-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmed: true, executeLive: true, idempotencyKey: LIVE_LOOK_ORDER_KEY }),
      });
      const body = await response.json() as { ok?: boolean; duplicate?: boolean; code?: string; providerCostUsd?: number | null; plates?: Array<{ name: string; resultUrl?: string | null }> };
      if (body.duplicate) {
        setOrderNote("Deze bevestiging was al uitgevoerd. Er is niet nog een keer besteld.");
      } else if (response.ok && body.ok) {
        const cost = typeof body.providerCostUsd === "number" ? ` Werkelijke providerkosten $${body.providerCostUsd.toFixed(4)}.` : "";
        setOrderNote(`De twee varianten zijn gemaakt en de originele beelden blijven staan.${cost}`);
      } else if (body.code === "BILLING_UNCLEAR" || body.code === "BUDGET_REMAINING" || body.code === "PROVIDER_UNCLEAR") {
        setOrderNote("De uitvoering is gestopt. Er is geen tweede betaalde poging gedaan.");
      } else if (body.plates?.length) {
        setOrderNote("Een variant is opgeslagen. De rest is niet opnieuw besteld.");
      } else {
        setOrderNote("De bevestiging is niet uitgevoerd. Er is niets besteld.");
      }
    } catch {
      setOrderNote("De bevestiging is niet uitgevoerd. Er is niets besteld.");
    }
    setOrdering(false);
  }

  function saveDraft(next: CustomerDraft) {
    const key = selection ? draftKey(selection.id, selection.versionId) : draftKey(null, null, ensureProductionSessionId());
    window.sessionStorage.setItem(key, JSON.stringify(next));
    setEditDraft(next);
  }

  const localPlan = selection
    ? planLocalEdit(editDraft, current.join("\n"), {
        separateAudio: selection.separateAudio === true,
        bakedText: selection.bakedText === true,
        hasMusicStem: selection.separateAudio === true,
        hasVoiceStem: selection.separateAudio === true,
        hasPicture: true,
      })
    : null;
  async function confirmLocalEdit() {
    if (!selection || !localPlan?.executable || rendering) return;
    setRendering(true);
    setRenderNote(en ? "The video is being edited on this computer." : "De video wordt op deze computer gemonteerd.");
    try {
      const response = await fetch("/api/studio/customer-revision", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId: selection.id,
          versionId: selection.versionId,
          instruction: current.join("\n"),
          subtitle: editDraft.subtitle,
          spoken: editDraft.spoken,
          onscreen: editDraft.onscreen,
          website: editDraft.website,
          musicVolume: editDraft.musicVolume,
          voiceVolume: editDraft.voiceVolume,
          textSize: editDraft.textSize,
          textX: editDraft.textX,
          textY: editDraft.textY,
          textColor: editDraft.textColor,
          studioCredit: editDraft.studioCredit,
          timecode: editDraft.timecode,
          timecodeEnd: editDraft.timecodeEnd,
        }),
      });
      const body = (await response.json()) as { ok?: boolean; code?: string; videoUrl?: string; reused?: boolean; question?: string };
      if (!response.ok || !body.ok) {
        setRenderNote(body.code === "SPEECH_DRIFT"
          ? (body.question || "Je hebt de gesproken tekst aangepast. Wil je deze zin opnieuw laten inspreken?") + " Een nieuwe opname en de bijbehorende lipsync hebben nog geen klantprijs. Er is niets besteld. De oorspronkelijke opname blijft staan."
          : body.code === "REVISION_NOT_READY"
          ? (localPlan.blockedReason || (en ? "Fill in the missing fields first." : "Vul eerst de ontbrekende velden in."))
          : (en ? "The edit did not finish. The previous video is still there." : "De bewerking is niet afgerond. De vorige video blijft staan."));
        setRendering(false);
        return;
      }
      setRenderNote(body.reused
        ? (en ? "This edit was already made. Opening that version." : "Deze bewerking bestond al. Die versie wordt geopend.")
        : (en ? "The new version is ready." : "De nieuwe versie is klaar."));
      router.push(`/studio/app?edit=${selection.id}`);
    } catch {
      setRenderNote(en ? "The edit did not finish. The previous video is still there." : "De bewerking is niet afgerond. De vorige video blijft staan.");
      setRendering(false);
    }
  }

  async function startLiveProduction() {
    if (simulating || !confirmed || (fromPublicChat && publicQuote !== "ready") || (!fromPublicChat && !savedConcept && !canStartChatProduction)) return;
    setSimulating(true);
    setSimulationNote(en ? "Starting production…" : "Productie wordt gestart…");
    try {
      const chatOrder = fromPublicChat || !savedConcept;
      const photoMotion = plan?.photoMotionQuote;
      const musicAction = plan?.proposal?.basicAction?.kind === "music_generation" ? plan.proposal.basicAction : null;
      if (musicAction && typeof plan?.livePriceHc === "number") {
        const music = await fetch("/api/studio/audio-library/generate-music", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            prompt: musicAction.prompt,
            durationSeconds: musicAction.durationSeconds,
            instrumental: musicAction.instrumental,
            confirmed: true,
            clientMutationId: `chat-music:${planKey}:${musicAction.hc}`,
          }),
        });
        const musicBody = (await music.json()) as { ok?: boolean; error?: string; code?: string; asset?: { audioUrl?: string } };
        if (!music.ok || musicBody.ok === false) {
          setSimulationNote(musicBody.error || musicBody.code || (en ? "The music track could not be ordered. Nothing was charged." : "De muziektrack kon niet worden besteld. Er is niets afgeschreven."));
          setSimulating(false);
          return;
        }
        setSimulationNote(en ? "The music track is ready in your private library." : "De muziektrack staat in je privébibliotheek.");
        setSimulating(false);
        return;
      }
      const started = await fetch("/api/studio/customer-production", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          live: true,
          confirmed: true,
          chatOrder,
          messages: chatOrder ? current : messages.length ? messages : [savedConcept?.request || editedStoryboard?.title || "O DENNENBOOM"],
          quoteHash: plan?.productQuoteHash ?? photoMotion?.hash ?? "live",
          ...(plan?.productQuoteHash ? { locale } : {}),
          ...(photoMotion ? { photoMotion: { reference: photoMotion.reference, locale, consent: true } } : {}),
          ...(presetId && !plan?.productQuoteHash ? { presetId } : {}),
          references: plan?.productQuoteHash ? plan.proposal.referencesReceived : [
            ...picks.map((pick) => ({ kind: pick.item.kind, id: pick.item.id, name: pick.item.name })),
            ...readyMedia.map((item) => ({ kind: item.kind, id: item.assetId, name: item.fileName, role: item.role, segment: item.segment })),
          ],
          approvedMaxHc: fromPublicChat || !savedConcept ? plan?.livePriceHc : undefined,
          title: fromPublicChat ? null : editedStoryboard?.title ?? savedConcept?.storyboard?.title ?? plan?.musicStoryboard?.title ?? null,
          projectId: fromPublicChat || plan?.productQuoteHash ? undefined : conceptProjectId || new URLSearchParams(window.location.search).get("projectId") || undefined,
          regenMode: window.localStorage.getItem("studio-regen-freedom") || "review_myself",
        }),
      });
      const body = (await started.json()) as { ok?: boolean; code?: string; projectId?: string; status?: string; videoUrl?: string | null; reason?: string };
      if (!started.ok || !body.ok || !body.projectId) {
        if (body.code === "QUOTE_CHANGED") {
          setConfirmed(false);
          setQuotedKey("");
          setPlanRefresh((value) => value + 1);
        }
        setSimulationNote(body.code === "QUOTE_CHANGED"
          ? (en ? "The current price exceeds the approved amount. Nothing was ordered." : "De actuele prijs is hoger dan het bevestigde bedrag. Er is niets besteld.")
          : body.reason || body.code || (en ? "Production did not start. Nothing was ordered." : "De productie is niet gestart. Er is niets besteld."));
        setSimulating(false);
        return;
      }
      const projectId = body.projectId;
      window.sessionStorage.setItem("hc-studio-motion-job", projectId);
      setSimulationNote(en ? "Order received." : "Bestelling ontvangen.");
      if (photoMotion) setConfirmed(false);
      for (let attempt = 0; attempt < 400; attempt += 1) {
        if (body.videoUrl) break;
        await new Promise((resolve) => setTimeout(resolve, 3000));
        const poll = await fetch(`/api/studio/customer-production?projectId=${encodeURIComponent(projectId)}`, { cache: "no-store" });
        const next = (await poll.json()) as { ok?: boolean; status?: string; phase?: string; videoUrl?: string | null; code?: string };
        if (next.status === "awaiting_first_approval" || next.status === "awaiting_final_approval" || next.status === "needs_review") {
          setSimulationNote(next.status === "needs_review"
            ? (en ? "Production needs a review before it can continue." : "De productie vraagt eerst een beoordeling voordat hij verder kan.")
            : (en ? "Your review is ready." : "Je beoordeling staat klaar."));
          setChatReviewHref(`/studio/app/projects/${projectId}${photoMotion ? "" : "/review"}`);
          if (next.videoUrl) {
            setChatVideoUrl(next.videoUrl);
            window.sessionStorage.setItem("hc-studio-chat-result", JSON.stringify({
              videoUrl: next.videoUrl,
              reviewHref: `/studio/app/projects/${projectId}${photoMotion ? "" : "/review"}`,
            }));
          }
          setSimulating(false);
          return;
        }
        if (next.videoUrl && next.status === "completed") {
          setSimulationNote(en ? "The production is ready." : "De productie is klaar.");
          setChatVideoUrl(next.videoUrl);
          setChatReviewHref(`/studio/app/projects/${projectId}${photoMotion ? "" : "/review"}`);
          window.sessionStorage.setItem("hc-studio-chat-result", JSON.stringify({
            videoUrl: next.videoUrl,
            reviewHref: `/studio/app/projects/${projectId}${photoMotion ? "" : "/review"}`,
          }));
          window.dispatchEvent(new Event("hc-studio-wallet"));
          setPlanRefresh((value) => value + 1);
          setSimulating(false);
          return;
        }
        if (!poll.ok || next.status === "failed") {
          setSimulationNote(photoMotion
            ? next.code === "INSUFFICIENT_HC"
              ? (en ? "Insufficient HC. The photo was not sent." : "Onvoldoende HC. De foto is niet verstuurd.")
              : studioChatFailureCopy(next.code, en)
            : next.code || (en ? "Production stopped. Completed shots stay saved." : "De productie is gestopt. Afgeronde shots blijven bewaard."));
          setSimulating(false);
          return;
        }
        setSimulationNote(photoMotionPhaseLabel(next.phase, en));
      }
      setSimulationNote(en ? "Production is still running. Open the project to follow it." : "De productie loopt nog. Open het project om verder te kijken.");
      setSimulating(false);
    } catch {
      setSimulationNote(en ? "Production did not start. Nothing was ordered." : "De productie is niet gestart. Er is niets besteld.");
      setSimulating(false);
    }
  }

  async function confirmSimulation() {
    const quoteHash = plan?.runPlan?.quoteHash;
    if (!quoteHash || simulating || !plan?.runPlan?.simulationReady) return;
    setSimulating(true);
    setSimulationNote(en ? "The local proof is being assembled. No provider is called." : "De lokale proef wordt gemonteerd. Er gaat niets naar een provider.");
    try {
      const response = await fetch("/api/studio/customer-production", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages, quoteHash, confirmed: true }),
      });
      const body = (await response.json()) as { ok?: boolean; code?: string; videoUrl?: string; projectId?: string };
      if (!response.ok || !body.ok || !body.videoUrl) {
        setSimulationNote(body.code === "QUOTE_CHANGED"
          ? (en ? "The proposal changed. Confirm the new one." : "Het voorstel is gewijzigd. Bevestig het nieuwe voorstel.")
          : (en ? "The proof was not made. Nothing was ordered." : "De proef is niet gemaakt. Er is niets besteld."));
        setSimulating(false);
        return;
      }
      setSimulationNote(en ? "Simulation ready. New pictures and voices were not generated." : "Simulatie klaar. Nieuwe beelden en stemmen zijn niet gegenereerd.");
      router.push(body.projectId ? `/studio/app?edit=${body.projectId}` : "/studio/app");
    } catch {
      setSimulationNote(en ? "The proof was not made. Nothing was ordered." : "De proef is niet gemaakt. Er is niets besteld.");
      setSimulating(false);
    }
  }

  useEffect(() => {
    if (readPublicChatSource() || !selection) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ quote: "1", messages: currentKey });
    void fetch(`/api/studio/customer-production?${query.toString()}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const body = await response.json() as { shieldedQuote?: { totalHc?: number; note?: string } | null };
        if (controller.signal.aborted) return;
        if (typeof body.shieldedQuote?.totalHc === "number") {
          setShieldedQuoteHc(body.shieldedQuote.totalHc);
          setShieldedQuoteNote(body.shieldedQuote.note ?? "");
        } else {
          setShieldedQuoteHc(null);
          setShieldedQuoteNote("");
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [currentKey, selection]);

  useEffect(() => {
    const publicSource = readPublicChatSource();
    const conceptId = publicSource ? null : new URLSearchParams(window.location.search).get("musicConcept");
    if (!current.length && !conceptId) return;
    const controller = new AbortController();
    const references = [
      ...(selection ? [{ kind: "video" as const, id: selection.id, name: selection.title }] : []),
      ...picks.map((pick) => ({
        kind: pick.item.kind, id: pick.item.id, name: pick.item.name,
        role: ({
          START_FRAME: "start", INTERMEDIATE_FRAME: "middle", END_FRAME: "end", PRODUCT_REFERENCE: "product",
          CLOTHING_REFERENCE: "outfit", REFERENCE_ONLY: "reference",
        } as Partial<Record<LibraryPick["role"], ChatMediaCard["role"]>>)[pick.role],
      })),
      ...readyMedia.map((item) => ({ kind: item.kind, id: item.assetId, name: item.fileName, role: item.role, segment: item.segment, variantId: item.variantId })),
    ];
    const music = conceptId || selection ? readRememberedMusic() : null;
    queueMicrotask(() => setSelectedMusic(music));
    if (conceptId) {
      rememberMusicConceptId(conceptId);
      queueMicrotask(() => setConceptProjectId(conceptId));
      void fetch(`/api/studio/music-concept?projectId=${encodeURIComponent(conceptId)}`, { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) return;
          const body = (await response.json()) as { project?: { studioHandoffJson?: MusicConceptRecord } };
          if (!controller.signal.aborted && body.project?.studioHandoffJson?.kind === "music-concept") {
            const concept = body.project.studioHandoffJson;
            setSavedConcept(concept);
            setEditedStoryboard(concept.storyboard);
            rememberSelectedMusic(concept.music);
            setSelectedMusic(concept.music);
          }
        })
        .catch(() => undefined);
      return () => controller.abort();
    }
    void fetch("/api/studio/customer-plan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        messages: current,
        latestMessage: messages.at(-1) ?? "",
        recentMessages: messages.slice(-8),
        references,
        locale: en ? "en" : "nl",
        quoteForPublicChat: publicSource || !selection,
        ownedMontage: !publicSource && !selection,
        presetId: publicSource || selection ? null : presetId,
        conceptId: publicSource || !selection ? null : window.sessionStorage.getItem(STUDIO_FILM_CONCEPT_KEY),
        memory: publicSource || !selection ? null : parseCustomerMemory(window.sessionStorage.getItem(STUDIO_CUSTOMER_MEMORY_KEY)),
        music,
        platforms: ["tiktok"],
        cast: selection?.id === "local-episode-onder-de-lampen"
          ? [{ name: "DESIGNER", kind: "woman" }, { name: "Rasta", kind: "man" }, { name: "CHEFF", kind: "mascot" }, { name: "Sergio", kind: "man" }]
          : [],
      }),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("plan");
        const nextPlan = (await response.json()) as PlanResponse;
        if (controller.signal.aborted) return;
        setPlan(nextPlan);
        setQuotedKey(planKey);
        setEditedStoryboard((current) => current ?? nextPlan.musicStoryboard ?? null);
        setError("");
        setConfirmed(false);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted || (reason instanceof DOMException && reason.name === "AbortError")) return;
        setError(en ? "The proposal could not be made." : "Het voorstel kon niet worden gemaakt.");
      });
    return () => controller.abort();
  }, [current, messages, picks, readyMedia, planKey, en, selection, planRefresh, presetId]);

  function rememberNote(text: string, message = "") {
    setProductNote(text);
    setNoteHistory((history) => noteRemember(history, text, message));
    window.sessionStorage.setItem("hc-continuity-note", text);
    if (text.trim()) {
      setStudioReplies((current) => {
        const next = current[current.length - 1] === text ? current : [...current, text];
        window.sessionStorage.setItem(scopedRepliesKey(), JSON.stringify(next));
        return next;
      });
    }
  }

  function addFollowUp(event: FormEvent) {
    event.preventDefault();
    const next = followUp.trim();
    if (!next || chatBusy || chatSaveError || readThread() !== messages) return;
    const earlier = messages;
    writeThread([...messages, next]);
    setFollowUp("");
    setConfirmed(false);
    setPendingCapability(null);
    setError("");
    if (!selection && !savedConcept) return;
    if (parseLiveCaptionEdit(next) || parseLiveTimelineEdit(next)) {
      const projectId = selection?.id || conceptProjectId || new URLSearchParams(window.location.search).get("projectId");
      setPendingCapability(null);
      setChatBusy(true);
      void runChatCapabilityTurn({ message: next, projectId }).then((turn) => {
        rememberNote(turn?.reply ?? "Het revisievoorstel kon niet worden gemaakt. Er is niets aangepast.", next);
        setPendingCapability(turn?.pending ?? null);
      }).finally(() => setChatBusy(false));
      return;
    }
    const videoIds = chatMedia.filter((item) => item.kind === "video" && item.role === "edit" && item.progress === 100).map((item) => item.assetId);
    const audioAssetIds = chatMedia.filter((item) => item.kind === "audio" && item.progress === 100).map((item) => item.assetId);
    if (videoIds.length && requestsLocalMontage(next) && !requestsSemanticVideoAnalysis(next) &&
      localMontageSupportsRequest({ videoAssetIds: videoIds, audioAssetIds, message: next }, [...earlier, next].join("\n"))) {
      setPendingCapability(null);
      setChatBusy(true);
      void (async () => {
        const draft = await fetch("/api/studio/customer-chat-draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectId: conceptProjectId ?? undefined, messages: [...messages, next], live: false }),
        }).then((response) => response.ok ? response.json() : null);
        if (!draft?.projectId) throw new Error("DRAFT_UNAVAILABLE");
        setConceptProjectId(draft.projectId);
        if (draft.draft) rememberActiveChatDraft(draft.draft);
        rememberNote("Ik monteer je bestaande bronnen tot een bewerkbare privéproductie. Kosten: 0 HC.", next);
        setPendingCapability({ capabilityId: "montage_local", message: next, hc: 0, projectId: draft.projectId,
          montage: { assetIds: videoIds, audioAssetIds } });
      })().catch(() => rememberNote("Studio kon het montagevoorstel niet opslaan. Er is geen montage gestart.", next))
        .finally(() => setChatBusy(false));
      return;
    }
    const directed = planChatDirectorTurn({ message: next, earlier });
    window.sessionStorage.setItem("hc-chat-director", JSON.stringify(directed));
    window.dispatchEvent(new Event("hc-chat-director"));
    const previousDraft = readActiveChatDraft<ReturnType<typeof draftFromConversation>>();
    const production = draftFromConversation([...messages, next], previousDraft);
    rememberActiveChatDraft(production);
    const storedDraft = previousDraft;
    setChatBusy(true);
    const persistChat = fetch("/api/studio/customer-chat-draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: conceptProjectId || storedDraft?.projectId || new URLSearchParams(window.location.search).get("projectId") || undefined,
        messages: [...messages, next],
        title: production.summary || "Studio-chatconcept",
        live: true,
      }),
    }).then((response) => response.json()).then((body: { projectId?: string; draft?: typeof production; followUpQuestion?: string | null; live?: boolean }) => {
      if (body.draft) {
        const stored = { ...body.draft, projectId: body.projectId ?? body.draft.projectId };
        rememberActiveChatDraft(stored);
        if (!(isEventSoundInstruction(next) || isMusicVolumeInstruction(next) || isStyleInstruction(next))) {
          if (stored.summary) rememberNote([stored.summary, body.followUpQuestion].filter(Boolean).join(" "), next);
          if (stored.studioReplies?.length) setStudioReplies(stored.studioReplies);
        }
        if (stored.projectId) setConceptProjectId(stored.projectId);
        return stored;
      }
      return production;
    }).catch(() => production).finally(() => setChatBusy(false));
    if (directed.intent === "accept_prepare") {
      rememberNote(directed.summaryNl, next);
      void persistChat.then((ready) => router.push(filledTemplateHref(ready)));
      return;
    }
    void persistChat.then(async (ready) => {
      const projectId = ready.projectId || conceptProjectId;
      const videoIds = chatMedia.filter((item) => item.kind === "video" && item.progress === 100).map((item) => item.assetId);
      const audioId = chatMedia.find((item) => item.kind === "audio" && item.progress === 100)?.assetId ?? null;
      const turnIndex = messages.length;
      const placeTurnReply = (reply: string) => {
        setStudioReplies((current) => {
          const nextReplies = [...current];
          while (nextReplies.length <= turnIndex) nextReplies.push("");
          nextReplies[turnIndex] = reply;
          window.sessionStorage.setItem(scopedRepliesKey(), JSON.stringify(nextReplies));
          return nextReplies;
        });
      };
      if (videoIds.length && requestsSemanticVideoAnalysis(next)) {
        const response = await fetch("/api/studio/chat-media", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "semantic-plan", projectId, assetIds: videoIds }),
        });
        const body = await response.json().catch(() => null) as { reply?: string; replyNl?: string } | null;
        placeTurnReply(body?.reply || body?.replyNl || (en ? "The semantic analysis was not started. Nothing was charged." : "De inhoudelijke analyse is niet gestart. Er is niets afgeschreven."));
      } else if (videoIds.length && /analys/i.test(next)) {
        const response = await fetch("/api/studio/chat-media", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "analyze", projectId, assetIds: videoIds }),
        });
        const body = await response.json().catch(() => null) as { reply?: string } | null;
        placeTurnReply(body?.reply || (en ? "The video could not be analyzed. Nothing was charged." : "De video kon niet worden geanalyseerd. Er is niets afgeschreven."));
      } else if (isEventSoundInstruction(next) || isMusicVolumeInstruction(next) || isStyleInstruction(next)) {
        return;
      } else {
        const imageIds = chatMedia.filter((item) => item.kind === "image" && item.progress === 100).map((item) => item.assetId);
        const turn = await runChatCapabilityTurn({
          message: next,
          assetIds: videoIds.length ? videoIds : imageIds,
          audioAssetId: audioId,
          projectId: selection?.id ?? projectId,
        });
        if (turn) {
          placeTurnReply(turn.reply);
          if (turn.previewUrl) setChatVideoUrl(turn.previewUrl);
          setPendingCapability(turn.pending ?? null);
        }
      }
    });
    const soundProjectId = selection?.id || conceptProjectId || new URLSearchParams(window.location.search).get("projectId");
    if (soundProjectId && (isEventSoundInstruction(next) || isMusicVolumeInstruction(next) || isStyleInstruction(next))) {
      const styleOnly = isStyleInstruction(next) && !isEventSoundInstruction(next) && !isMusicVolumeInstruction(next);
      void fetch("/api/studio/customer-production", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: soundProjectId, instruction: next }),
      }).then(async (response) => {
        const body = (await response.json().catch(() => null)) as { ok?: boolean; summary?: string } | null;
        rememberNote(body?.ok
          ? (body.summary || (styleOnly
            ? (en ? "Only the text layers changed. Picture and motion stay." : "Alleen de tekstlagen zijn veranderd. Beeld en beweging blijven staan.")
            : (en ? "Only the sound layers changed. Picture and motion stay." : "Alleen de geluidslagen zijn veranderd. Beeld en beweging blijven staan.")))
          : (styleOnly
            ? (en ? "The text change did not finish. The picture stays as it is." : "De tekstwijziging is niet afgerond. Het beeld blijft staan.")
            : (en ? "The sound change did not finish. The picture stays as it is." : "De geluidswijziging is niet afgerond. Het beeld blijft staan.")), next);
      }).catch(() => {
        rememberNote(styleOnly
          ? (en ? "The text change did not finish. The picture stays as it is." : "De tekstwijziging is niet afgerond. Het beeld blijft staan.")
          : (en ? "The sound change did not finish. The picture stays as it is." : "De geluidswijziging is niet afgerond. Het beeld blijft staan."), next);
      });
      return;
    }
    if (directed.intent === "other" || /einde grappiger|medewerker de laatste zin/i.test(next)) {
      rememberNote(`${production.summary} Laatste scène: ${production.scenes.at(-1)?.speaker ?? "niemand"} zegt “${production.scenes.at(-1)?.line ?? ""}”. Er start geen betaalde productie.`, next);
      return;
    }
    if (selection?.id !== "local-episode-onder-de-lampen" && (directed.changesMusicOnly || directed.intent === "clothing" || directed.intent === "flashback" || directed.intent === "logo_end_only" || directed.intent === "reuse_characters" || directed.intent === "confirm_costs")) {
      const clothingContext = `${messages.join(" ")} ${next}`;
      const clothing = directed.intent === "clothing" && christmasLogicAllowed(clothingContext)
        ? ` ${episode3ChristmasVisitChoices(clothingContext).map((choice) => `${choice.characterName}: ${choice.garments}`).join(" · ")}`
        : "";
      rememberNote(`${directed.summaryNl}${directed.followUpQuestion ? ` ${directed.followUpQuestion}` : ""}${clothing} Er start geen nieuwe beeld-, stem- of muziekproductie buiten het genoemde onderdeel.`, next);
      return;
    }
    const memory = parseCustomerMemory(window.sessionStorage.getItem(STUDIO_CUSTOMER_MEMORY_KEY));
    const heardProject = selection ? speechProjectById(selection.id) : null;
    const local = planCustomerTurn({
      message: next,
      pinned: editDraft.pinned,
      earlier,
      memory,
      audio: heardProject ? workingAudioContext(heardProject) : undefined,
      selectedTitle: selection?.title ?? null,
      products: selection?.id === "local-episode-onder-de-lampen" ? LAMP_PRODUCTS : undefined,
      productLayout,
      cast: selection?.id === "local-episode-onder-de-lampen"
        ? [{ name: "DESIGNER", kind: "woman" }, { name: "Rasta", kind: "man" }, { name: "CHEFF", kind: "mascot" }, { name: "Sergio", kind: "man" }]
        : [],
    });
    const productPatch = local.patches.find((patch) => patch.setting === "productLayout");
    if (productPatch) {
      const nextLayout = JSON.parse(String(productPatch.value)) as ProductLayout;
      setProductLayout(nextLayout);
      rememberNote(local.summary, next);
      window.localStorage.setItem("hc-product-layout", JSON.stringify(nextLayout));
      return;
    }
    if (local.patches.length === 0 && (local.questions.length > 0 || /productieconcept blijft/.test(local.summary))) {
      setError(local.questions[0] || local.summary);
      return;
    }
    const base = local.patches.length > 0
      ? { ...applyTurnToDraft(editDraft, local), notes: { ...editDraft.notes, Regie: local.summary } }
      : editDraft;
    if (local.patches.length > 0) saveDraft(base);
    if (interpretationRoute(next, local) === "local") {
      rememberNote(local.summary, next);
      return;
    }
    void fetch("/api/studio/customer-interpretation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: next,
        earlier,
        live: true,
        task: "simple",
        draft: {
          musicVolume: base.musicVolume,
          subtitle: base.subtitle,
          spoken: base.spoken,
          versionNumber: selection?.versionNumber ?? null,
          pinned: base.pinned,
        },
        memory,
      }),
    }).then(async (response) => {
      if (!response.ok) return;
      const body = await response.json() as { turn?: { source?: string; summary?: string } };
      if (body.turn?.source !== "llm") return;
      const patched = applyTurnToDraft(base, body.turn as Parameters<typeof applyTurnToDraft>[1]);
      saveDraft({ ...patched, notes: { ...patched.notes, Regie: body.turn.summary ?? "" } });
    }).catch(() => undefined);
  }

  const heardProject = selection ? speechProjectById(selection.id) : null;
  const latestMessage = messages[messages.length - 1] ?? "";
  const correction = heardProject && latestMessage ? performanceRevision(heardProject, latestMessage, workingAudioContext(heardProject)) : null;
  const wireQuote = heardProject && latestMessage ? wireMeaningQuote(latestMessage, heardProject) : null;
  const correctionReady = Boolean(correction && correction.lineCount === 3 && correction.withinCeiling && correction.takes.some((take) => take.text.startsWith("Mon dieu… laat maar zien")));
  const visuals = selection?.id === "local-episode-onder-de-lampen" ? lampVisualChoice() : null;
  const proposal = plan?.proposal;
  const canStartChatProduction = Boolean(
    quotedKey === planKey && !plan?.executionUnavailable && proposal?.totalKnown && plan?.livePriceHc === proposal.totalHc &&
    typeof plan?.availableHc === "number" && plan.availableHc >= proposal.totalHc &&
    !proposal.questions.length && !proposal.referencePlan?.missing.length &&
    (plan.photoMotionQuote ? chatMedia.every((item) => item.progress === 100)
      : chatMedia.every((item) => item.progress === 100)) &&
    (!presetId || plan.preset?.orderable === true) &&
    !plan.rejected.length && !selection &&
    !chatBusy && !chatSaveError,
  );
  const publicQuote = publicChatQuoteState({
    currentKey: planKey,
    quotedKey,
    totalHc: plan?.livePriceHc,
    availableHc: plan?.availableHc,
  });
  const director = plan?.director ?? storedDirector;

  function updateProductChoice(text: string) {
    setConfirmed(false);
    setSimulationNote("");
    writeThread([...messages, text]);
  }
  const styles = [
    ["wide", en ? "Dynamic" : "Dynamisch"],
    ["close_up", "Macro"],
    ["detail_shot", en ? "Luxury" : "Luxe"],
    ["medium", en ? "Artisanal" : "Ambachtelijk"],
  ] as const;
  const productChoices = proposal?.productMusic != null && !chatVideoUrl ? (
    <fieldset disabled={simulating || quotedKey !== planKey} style={{ border: 0, padding: 0, minWidth: 0 }}>
      <legend><strong>{en ? "Choose a presentation for each photo" : "Kies per foto een presentatie"}</strong></legend>
      {proposal.shots.map((shot, i) => (
        <div key={shot.id} style={{ marginBlock: "1rem", overflowWrap: "anywhere" }}>
          <label>
            <strong>{i + 1}. {shot.title} · 6 s</strong>
            <select style={{ display: "block", width: "100%", marginTop: 6, padding: 8 }} value={shot.camera}
              onChange={event => updateProductChoice(`Product ${i + 1} · ${event.target.selectedOptions[0]!.text}`)}>
              {styles.map(([camera, label]) => <option key={camera} value={camera}>{label}</option>)}
            </select>
          </label>
          <p>{shot.gaze}</p>
        </div>
      ))}
      <label>
        <input type="checkbox" checked={proposal.productMusic}
          onChange={event => updateProductChoice(event.target.checked ? (en ? "New music" : "Nieuwe muziek") : (en ? "Without music" : "Zonder muziek"))} />
        {en ? " Instrumental music (+15 HC)" : " Instrumentale muziek (+15 HC)"}
      </label>
      <p className="s2-muted">{en ? "Changes update the proposal. You confirm the final price separately." : "Elke wijziging werkt het voorstel bij. Je bevestigt de definitieve prijs apart."}</p>
    </fieldset>
  ) : null;

  if (fromPublicChat) {
    const price = plan?.livePriceHc;
    return (
      <main className="s2-home">
        <h1>{en ? "Your Studio proposal" : "Jouw Studio-voorstel"}</h1>
        <section className="s2-note" aria-label={en ? "Your request" : "Jouw opdracht"}>
          {messages.map((message, index) => <p key={index} style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{message}</p>)}
          {proposal?.summary ? <p>{proposal.summary}</p> : null}
          {productChoices}
          <form onSubmit={(event) => {
            event.preventDefault();
            if (!followUp.trim() || simulating) return;
            setConfirmed(false);
            setSimulationNote("");
            writeThread([...messages, followUp.trim()]);
            setFollowUp("");
          }}>
            <label>
              {en ? "Refine your idea" : "Verfijn je idee"}
              <textarea value={followUp} maxLength={400} rows={2} onChange={(event) => setFollowUp(event.target.value)} />
            </label>
            <button type="submit" className="s2-quiet" disabled={!followUp.trim() || simulating}>{en ? "Update proposal" : "Werk voorstel bij"}</button>
          </form>
        </section>
        <section className="s2-price-card" aria-label={en ? "Price estimate" : "Prijsinschatting"}>
          <h2>{en ? "Production price" : "Productieprijs"}</h2>
          <p>{typeof price === "number"
            ? plan?.productQuoteHash ? `${price} HC` : (en ? `Up to ${price} HC for this production` : `Maximaal ${price} HC voor deze productie`)
            : error || (quotedKey !== planKey && currentKey
              ? (en ? "Calculating the HC price…" : "Prijs in HC wordt berekend…")
              : plan?.executionUnavailable ?? (en ? "There is no live price for this proposal. Nothing can be started." : "Voor dit voorstel is nog geen live prijs beschikbaar. Er kan niets starten."))}</p>
          {typeof price === "number" && typeof plan?.availableHc === "number"
            ? <p>{en ? `Balance: ${plan.availableHc} HC` : `Saldo: ${plan.availableHc} HC`}</p>
            : typeof price === "number" ? <p>{en ? "The HC balance could not be verified." : "Het HC-saldo kon niet worden gecontroleerd."}</p> : null}
          {publicQuote === "insufficient" ? (
            <p>
              {en ? "Your balance is too low. " : "Je saldo is te laag. "}
              <Link href={`/pricing?lang=${locale}`} prefetch={false}>{en ? "View HC packs" : "Bekijk HC-pakketten"}</Link>
            </p>
          ) : null}
          <p>{en ? "No HC is reserved until you start production." : "Er wordt pas HC gereserveerd als je de productie start."}</p>
          <button className="s2-primary" type="button" disabled={simulating || publicQuote !== "ready"} onClick={() => setConfirmed(true)}>
            {en ? "Keep this proposal" : "Dit voorstel aanhouden"}
          </button>
          {confirmed && publicQuote === "ready" ? (
            <>
              {plan?.photoMotionQuote ? <p>{en ? "By ordering you confirm you have permission to animate the photo. HomeCheff Studio processes the photo privately."
                : "Met je bestelling bevestig je dat je de foto mag animeren. HomeCheff Studio verwerkt de foto privé."}</p> : null}
              <button className="s2-primary" type="button" disabled={simulating} onClick={() => void startLiveProduction()}>
                {(plan?.photoMotionQuote || plan?.productQuoteHash) ? (en ? `Order for ${price} HC` : `Bestel voor ${price} HC`) : (en ? "Start production" : "Start productie")}
              </button>
            </>
          ) : null}
          {simulationNote ? <p role="status">{simulationNote}</p> : null}
          {chatReviewHref ? <Link href={chatReviewHref}>{en ? "Open your project" : "Open je project"}</Link> : null}
        </section>
        <Link href="/studio/app">{en ? "Open the Studio workspace" : "Open de Studio-werkruimte"}</Link>
      </main>
    );
  }

  return (
    <main className="s2-home">
      <h1>{savedConcept?.storyboard.title || selection?.title || (en ? "Proposal" : "Voorstel")}</h1>
      {director && !presetId && (selection || savedConcept) ? (
        <section className="s2-note">
          <p>{director.summaryNl}</p>
          {director.followUpQuestion ? <p>{director.followUpQuestion}</p> : null}
          {director.choices.length > 0 ? (
            <div className="s2-actions">
              {director.choices.map((choice) => (
                <button key={choice} type="button" className="s2-quiet" onClick={() => setFollowUp(choice)}>{choice}</button>
              ))}
            </div>
          ) : null}
          {director.intent === "clothing" && christmasLogicAllowed(`${messages.join(" ")} ${followUp}`) ? (
            <ul>
              {episode3ChristmasVisitChoices(`${messages.join(" ")} ${followUp}`).map((choice) => (
                <li key={choice.characterName}>{choice.characterName}: {choice.garments}</li>
              ))}
            </ul>
          ) : null}
          <p className="s2-muted">{en ? "Accepting a proposal, preparing a project, confirming costs and starting paid production stay separate." : "Voorstel accepteren, project voorbereiden, kosten bevestigen en betaalde productie starten blijven aparte stappen."}</p>
        </section>
      ) : null}
      {selectedMusic ? (
        <StudioMusicCard
          music={selectedMusic}
          en={en}
          onChange={() => router.push("/studio/app/tiktok/music")}
          onRemove={() => {
            rememberSelectedMusic(null);
            rememberMusicConceptId(null);
            setSelectedMusic(null);
          }}
        />
      ) : null}
      {selectedMusic && (editedStoryboard || savedConcept?.storyboard || plan?.musicStoryboard) ? (
        <>
          <StudioMusicStoryboardPanel
            music={selectedMusic}
            storyboard={(editedStoryboard || savedConcept?.storyboard || plan?.musicStoryboard)!}
            variants={savedConcept?.variants}
            en={en}
            onChange={setEditedStoryboard}
            onSave={() => {
              const storyboard = editedStoryboard || savedConcept?.storyboard || plan?.musicStoryboard;
              if (!storyboard) return;
              void fetch("/api/studio/music-concept", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  projectId: conceptProjectId,
                  music: selectedMusic,
                  request: currentKey || savedConcept?.request || storyboard.title,
                  title: savedConcept?.storyboard.title || storyboard.title,
                  storyboard,
                  platforms: storyboard.platforms,
                  references: savedConcept?.references?.length
                    ? savedConcept.references
                    : picks.map((pick) => ({ kind: pick.item.kind, id: pick.item.id, name: pick.item.name })),
                  episode3: Boolean(savedConcept?.variants?.length),
                }),
              }).then(async (response) => {
                const body = (await response.json()) as { ok?: boolean; projectId?: string; concept?: MusicConceptRecord };
                if (!body.ok || !body.projectId) {
                  setSaveNote(en ? "The storyboard was not saved." : "Het storyboard is niet bewaard.");
                  return;
                }
                rememberMusicConceptId(body.projectId);
                setConceptProjectId(body.projectId);
                if (body.concept) setSavedConcept(body.concept);
                setSaveNote(en ? "Storyboard saved. You can reopen this project later." : "Storyboard bewaard. Je kunt dit project later opnieuw openen.");
              });
            }}
          />
          {saveNote ? <p>{saveNote}</p> : null}
          <StudioMusicPreview music={selectedMusic} storyboard={(editedStoryboard || savedConcept?.storyboard || plan?.musicStoryboard)!} en={en} />
          {savedConcept ? (
            <section>
              <p>{en ? "This is a proposal. Production has not started yet." : "Dit is een voorstel. De productie is nog niet gestart."}</p>
              <button className="s2-primary" type="button" onClick={() => setConfirmed(true)}>
                {en ? "Keep this proposal" : "Dit voorstel aanhouden"}
              </button>
              {confirmed && !simulating ? <p>{en ? "The proposal is kept. Confirm the order to start production." : "Het voorstel blijft staan. Bevestig de bestelling om de productie te starten."}</p> : null}
          {simulationNote ? <p role="status">{simulationNote}</p> : null}
              {confirmed ? (
                <button className="s2-primary" type="button" disabled={simulating} onClick={() => void startLiveProduction()}>
                  {simulating ? (en ? "Production is running…" : "Productie loopt…") : (en ? "Start production" : "Start productie")}
                </button>
              ) : null}
              {simulationNote ? <p>{simulationNote}</p> : null}
            </section>
          ) : null}
        </>
      ) : null}
      {savedConcept ? null : <p>{selection?.title === "Dagelijkse proef"
        ? "Dit voorstel gaat alleen over de dagelijkse proef."
        : selection?.id === "local-episode-onder-de-lampen"
          ? "Dit voorstel gaat alleen over Onder de lampen."
          : selection ? (en ? "This proposal follows the open project." : "Dit voorstel volgt het geopende project.")
            : (en ? "Discuss your brief and review the plan before anything is ordered." : "Bespreek je opdracht en beoordeel het voorstel voordat er iets wordt besteld.")}</p>}
      {messages.length === 0 && !selection ? <p>{en ? "Describe what you want on the Studio page." : "Beschrijf op de Studio-pagina wat je wilt maken."}</p> : null}
      {!selection ? <Link className="s2-quiet" href="/studio/app?newChat=1" prefetch={false}>{en ? "New conversation" : "Nieuw gesprek"}</Link> : null}
      {error ? <p className="s2-note">{error}</p> : null}
      {!savedConcept ? (
        <>
          <section ref={chatThreadRef} className="s2-chat-thread" role="log" aria-label={en ? "Conversation" : "Gesprek"}>
            {messages.map((line, index) => (
              <div key={`${index}-${line.slice(0, 24)}`}>
                <p className="s2-chat-line s2-chat-customer">{line}</p>
                {proposal?.productMusic != null
                  ? index === messages.length - 1 && <p className="s2-chat-line s2-chat-studio" style={{ whiteSpace: "pre-line" }}>{plan?.chatTurn?.reply}</p>
                  : studioReplies[index] ? <p className="s2-chat-line s2-chat-studio">{studioReplies[index]}</p> : null}
              </div>
            ))}
            {chatBusy ? <p className="s2-chat-line s2-chat-studio">{en ? "Studio is thinking…" : "Studio denkt mee…"}</p> : null}
            {simulationNote ? <p className="s2-chat-line s2-chat-studio">{simulationNote}</p> : null}
            {(chatPreviewUrls.length ? chatPreviewUrls : chatVideoUrl ? [chatVideoUrl] : []).map((previewUrl) => (
              <div className="s2-chat-line s2-chat-studio" key={`chat-${previewUrl}`}>
                {/\.(png|jpe?g|webp|gif)(\?|$)/i.test(previewUrl) || previewUrl.startsWith("data:image") || /\/media\?kind=portrait/.test(previewUrl)
                  ? <img src={previewUrl} alt="" style={{ width: "100%", maxWidth: 360 }} />
                  : /\.(mp3|wav|m4a)(\?|$)/i.test(previewUrl) || previewUrl.includes("voice-library")
                    ? <audio controls src={previewUrl} />
                    : <video controls playsInline src={previewUrl} style={{ width: "100%", maxWidth: 360 }} />}
                {plan?.preset && chatVideoUrl && previewUrl === chatVideoUrl ? (
                  <p className="s2-muted">{en
                    ? "Technically delivered: duration, picture and sound were checked. The exact action is not automatically proven."
                    : "Technisch geleverd: duur, beeld en geluid zijn gecontroleerd. De exacte actie is niet automatisch bewezen."}</p>
                ) : null}
                <p>
                  <a href={`${previewUrl}${previewUrl.includes("?") ? "&" : "?"}download=1`}>{en ? "Download" : "Downloaden"}</a>
                  {chatReviewHref ? <> · <a href={chatReviewHref}>{en ? "Open production" : "Productie openen"}</a></> : null}
                  {" · "}
                  <button type="button" className="s2-quiet" onClick={() => setFollowUp(en ? "I want to discuss changes to this result." : "Ik wil wijzigingen aan dit resultaat bespreken.")}>{en ? "Discuss changes" : "Wijzigingen bespreken"}</button>
                  {" · "}
                  <button type="button" className="s2-quiet" onClick={() => { setConfirmed(false); setChatVideoUrl(""); window.sessionStorage.removeItem("hc-studio-chat-result"); setFollowUp(en ? "Make a new version of this preset." : "Maak een nieuwe versie van deze preset."); }}>{en ? "New version" : "Nieuwe versie"}</button>
                </p>
              </div>
            ))}
            {pendingCapability ? (
              <p className="s2-chat-line s2-chat-studio">
                <button type="button" className="s2-primary" disabled={chatBusy} onClick={() => {
                  const step = pendingCapability;
                  setPendingCapability(null);
                  setChatBusy(true);
                  void runChatCapabilityTurn({
                    message: step.message,
                    capabilityId: step.capabilityId,
                    confirmed: true,
                    assetIds: step.montage?.assetIds ?? chatMedia.filter((item) => item.progress === 100).map((item) => item.assetId),
                    audioAssetIds: step.montage?.audioAssetIds,
                    audioAssetId: chatMedia.find((item) => item.kind === "audio" && item.progress === 100)?.assetId ?? null,
                    projectId: step.projectId ?? conceptProjectId,
                    sourceVersion: step.sourceVersion,
                    consentConfirmed: /toestemming|consent/i.test(step.message),
                  }).then((turn) => {
                    if (!turn) return;
                    rememberNote(turn.reply);
                    if (turn.job) {
                      setMontageJob(turn.job);
                      setChatReviewHref(`/studio/app/projects/${turn.job.projectId}/review`);
                    } else if (turn.previewUrl) {
                      setChatPreviewUrls([]);
                      setChatVideoUrl(turn.previewUrl);
                    }
                    if (turn.retryable) {
                      setMontageJob(null);
                      setMontageRefresh((value) => value + 1);
                    }
                    setPendingCapability(turn.retryable ? step : turn.pending ?? null);
                  }).finally(() => setChatBusy(false));
                }}>{en ? "Approve this step" : "Keur deze stap goed"}{pendingCapability.hc != null ? ` (${pendingCapability.hc} HC)` : ""}</button>
              </p>
            ) : null}
            {(() => {
              const projectId = selection?.id ?? conceptProjectId;
              if (!projectId) return null;
              const job = montageJob?.projectId === projectId ? montageJob : null;
              return <LocalMontageProgress key={`${projectId}:${job?.id ?? "latest"}:${montageRefresh}`} projectId={projectId} initial={job} en={en} />;
            })()}
            {productNote && !studioReplies.includes(productNote) && selection?.id !== "local-episode-onder-de-lampen" ? <p className="s2-chat-line s2-chat-studio">{productNote}</p> : null}
            {chatReviewHref ? <p className="s2-chat-line s2-chat-studio"><a href={chatReviewHref}>{en ? "Open the review in this project" : "Open de beoordeling in dit project"}</a></p> : null}
            {plan?.variantTurn?.variants.length ? (
              <div className="s2-chat-line s2-chat-studio">
                <p>{plan.variantTurn.replyNl}</p>
                <div className="s2-chat-variants">
                  {plan.variantTurn.variants.map((variant) => (
                    <button key={variant.id} type="button" className="s2-quiet" aria-pressed={readyMedia.some((item) => item.variantId === variant.id || item.assetId === variant.id)} onClick={() => {
                      if (readyMedia.some((item) => item.variantId === variant.id || item.assetId === variant.id)) {
                        setChatMedia((items) => items.filter((item) => item.variantId !== variant.id && item.assetId !== variant.id));
                        return;
                      }
                      void fetch("/api/studio/characters/variant-select", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ variantId: variant.id, message: `Ik kies ${variant.name} als basis.` }),
                      }).then((response) => response.json()).then((body: { ok?: boolean; selected?: { characterId: string | null; portraitUrl: string } }) => {
                        const selected = body.selected;
                        if (!body.ok || !selected?.characterId) throw new Error("VARIANT_UNAVAILABLE");
                        const id = selected.characterId;
                        setChatMedia((items) => items.some((item) => item.variantId === variant.id) ? items : [...items, {
                          assetId: id, variantId: variant.id, fileName: variant.name, kind: "character", mimeType: null,
                          previewUrl: selected.portraitUrl, durationSeconds: null, progress: 100, state: "ready",
                        }]);
                      }).catch(() => setProductNote(en ? "This look could not be selected." : "Deze uitvoering kon niet worden gekozen."));
                    }}>
                      <img src={variant.portraitUrl} alt="" loading="lazy" decoding="async" />
                      <span>{variant.name}</span>
                      {readyMedia.some((item) => item.variantId === variant.id || item.assetId === variant.id) ? <span>{en ? "Selected" : "Geselecteerd"}</span> : null}
                    </button>
                  ))}
                </div>
                {plan.variantTurn.change.length ? <p>{en ? "Keep" : "Behouden"}: {plan.variantTurn.keep.join(", ")}. {en ? "Change" : "Aanpassen"}: {plan.variantTurn.change.join(", ")}. {plan.variantTurn.hc ?? 0} HC. {en ? "Paid editing starts only after approval." : "De betaalde bewerking start pas na akkoord."}</p> : null}
                {plan.variantTurn.approveCanonical && plan.variantTurn.selected ? (
                  <p>
                    <button type="button" className="s2-primary" disabled={chatBusy} onClick={() => {
                      const message = messages.at(-1) ?? "";
                      if (!message.trim()) return;
                      setChatBusy(true);
                      void fetch("/api/studio/characters/variant-approve", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ message, confirmed: true }),
                      }).then((response) => response.json()).then((body: { ok?: boolean; reply?: string; previewUrl?: string | null }) => {
                        setVariantEditNote(body.reply || (body.ok
                          ? (en ? "The approved look is saved." : "De goedgekeurde uitvoering is vastgelegd.")
                          : (en ? "The look was not saved." : "De uitvoering is niet vastgelegd.")));
                        if (body.previewUrl) setVariantEditPreview(body.previewUrl);
                        if (body.ok) setPlanRefresh((value) => value + 1);
                      }).finally(() => setChatBusy(false));
                    }}>{en ? "Save this approved look" : "Leg deze goedgekeurde uitvoering vast"} (0 HC)</button>
                  </p>
                ) : null}
                {plan.variantTurn.reviewPlates ? (
                  <p>
                    <button type="button" className="s2-primary" disabled={chatBusy} onClick={() => {
                      const message = [...messages].reverse().find((item) => /start- en eindbeeld|gezamenlijke start|gezamenlijke beelden|rook- en energiebedekking|voordat de videogeneratie/i.test(item)) ?? messages.at(-1) ?? "";
                      if (!message.trim()) return;
                      setChatBusy(true);
                      void fetch("/api/studio/affiliate-review-plates", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ message, confirmed: true }),
                      }).then((response) => response.json()).then((body: { ok?: boolean; reply?: string; plates?: Array<{ previewUrl: string }> }) => {
                        setVariantEditNote(body.reply || (body.ok
                          ? (en ? "The review stills are ready." : "De beoordelingsbeelden staan klaar.")
                          : (en ? "The stills did not start. Nothing was retried." : "De beelden zijn niet gestart. Er is geen nieuwe poging gedaan.")));
                        if (body.plates?.length) setReviewPlateUrls(body.plates.map((plate) => plate.previewUrl));
                      }).finally(() => setChatBusy(false));
                    }}>{en ? "Make the review stills" : "Maak de beoordelingsbeelden"}{plan.variantTurn.hc ? ` (${plan.variantTurn.hc} HC)` : ""}</button>
                  </p>
                ) : null}
                {plan.variantTurn.targetedEdit && plan.variantTurn.selected ? (
                  <p>
                    <button type="button" className="s2-primary" disabled={chatBusy} onClick={() => {
                      const message = messages.at(-1) ?? "";
                      if (!message.trim()) return;
                      setChatBusy(true);
                      void fetch("/api/studio/characters/variant-edit", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ message, confirmed: true }),
                      }).then((response) => response.json()).then((body: { ok?: boolean; reply?: string; previewUrl?: string | null; hcConsumed?: number }) => {
                        setVariantEditNote(body.reply || (body.ok
                          ? (en ? "The portrait is ready for review." : "Het portret staat klaar ter beoordeling.")
                          : (en ? "The edit did not start. Nothing was retried." : "De bewerking is niet gestart. Er is geen nieuwe poging gedaan.")));
                        if (body.previewUrl) setVariantEditPreview(body.previewUrl);
                      }).finally(() => setChatBusy(false));
                    }}>{en ? "Approve this edit" : "Keur deze bewerking goed"}{plan.variantTurn.hc ? ` (${plan.variantTurn.hc} HC)` : ""}</button>
                  </p>
                ) : null}
                {variantEditNote ? <p>{variantEditNote}</p> : null}
                {variantEditPreview ? (
                  <img src={variantEditPreview} alt={en ? "Portrait for review" : "Portret ter beoordeling"} style={{ width: "100%", maxWidth: 720, objectFit: "contain" }} />
                ) : null}
                {reviewPlateUrls.map((previewUrl) => (
                  <img key={previewUrl} src={previewUrl} alt={en ? "Review still" : "Beoordelingsbeeld"} style={{ width: "100%", maxWidth: 720, objectFit: "contain" }} />
                ))}
              </div>
            ) : null}
          </section>
          {chatSaveError ? <p role="alert">
            {en ? "The latest message was not confirmed as saved." : "Opslaan van het laatste bericht is niet bevestigd."}{" "}
            <button type="button" className="s2-quiet" onClick={() => setRetryChatSave((value) => value + 1)}>{en ? "Retry save" : "Probeer opslaan opnieuw"}</button>
          </p> : null}
          {plan?.preset?.recipe?.questions?.length ? (
            <section className="s2-stack" aria-label={en ? "Personalise this preset" : "Personaliseer deze preset"}>
              <p>{en ? "Choose only what matters for this preset, or let Studio decide." : "Kies alleen wat voor deze preset telt, of laat Studio kiezen."}</p>
              {plan.preset.recipe.questions.map((question) => {
                const recipe = studioPresetRecipe(plan.preset!.id);
                const selected = recipe ? readPresetChoiceAnswers(recipe, messages)[question.id] : "";
                return (
                <div key={question.id} className="s2-chips">
                  <strong>{en ? question.en : question.nl}</strong>
                  {question.choices.map((choice) => (
                    <button key={choice.id} type="button" className="s2-quiet s2-choice" aria-pressed={selected === choice.id} onClick={() => {
                      const line = `${en ? question.en : question.nl}: ${en ? choice.en : choice.nl}`;
                      if (messages.at(-1) === line) return;
                      setConfirmed(false);
                      writeThread([...messages.filter((item) => !new RegExp(`^(?:${question.nl}|${question.en}|${question.id})\\s*:`, "i").test(item)), line]);
                    }}>{selected === choice.id ? "✓ " : ""}{en ? choice.en : choice.nl}</button>
                  ))}
                  {selected === "own" && (question.id === "clothing" || question.id === "venue") ? (
                    <div className="s2-ref-actions">
                      <label className="s2-upload">{question.id === "clothing" ? (en ? "Upload outfit photo" : "Upload outfitfoto") : (en ? "Upload location photo" : "Upload locatiefoto")}<input type="file" accept="image/*" onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (!file) return;
                        const role = question.id === "clothing" ? "outfit" : "reference";
                        setPresetUploadNote(`${file.name} · ${(file.size / 1024).toFixed(0)} KB · ${en ? "Uploading" : "Uploaden"} 0%`);
                        void uploadStudioLibraryMedia(file, (progress) => {
                          setPresetUploadNote(`${file.name} · ${(file.size / 1024).toFixed(0)} KB · ${progress >= 100 ? (en ? "Processing" : "Verwerken") : `${en ? "Uploading" : "Uploaden"} ${progress}%`}`);
                        }, en).then((asset) => {
                          setChatMedia((current) => current.some((item) => item.assetId === asset.id && item.role === role) ? current : [...current, {
                            assetId: asset.id, role, fileName: asset.title || file.name, kind: "image",
                            mimeType: asset.mimeType ?? file.type, durationSeconds: null,
                            previewUrl: customerLibraryMediaUrl(asset.id), progress: 100, state: "ready",
                          }]);
                          setPresetUploadNote(`${asset.title || file.name} · ${en ? "Ready" : "Gereed"}`);
                        }).catch(() => {
                          setPresetUploadNote(en ? "The photo was not saved." : "De foto is niet opgeslagen.");
                          setProductNote(en ? "The photo was not saved." : "De foto is niet opgeslagen.");
                        });
                      }} /></label>
                      <button type="button" className="s2-quiet" onClick={() => setPresetPick(question.id === "clothing" ? "clothing" : "venue")}>
                        {en ? "Choose from library" : "Kies uit bibliotheek"}
                      </button>
                    </div>
                  ) : null}
                </div>
                );
              })}
              {presetUploadNote ? <p role="status">{presetUploadNote}</p> : null}
              {(() => {
                const recipe = studioPresetRecipe(plan.preset!.id);
                if (!recipe) return null;
                const unmatched = unmatchedPresetChoice(recipe, messages);
                const choices = readPresetChoices(recipe, messages);
                const answers = readPresetChoiceAnswers(recipe, messages);
                const action = selectedPresetAction(recipe.id, choices);
                const refs = chatMedia.filter((item) => item.progress === 100);
                return (
                  <div className="s2-order-summary">
                    <strong>{en ? "Your choices" : "Jouw keuzes"}</strong>
                    {unmatched ? <p>{en ? `“${unmatched}” is not available. Choose a listed action. Studio will not silently replace it.` : `“${unmatched}” is niet beschikbaar. Kies een getoonde actie. Studio vervangt haar niet stilzwijgend.`}</p> : <p>{presetChoiceSummary(recipe, choices, en, answers)}</p>}
                    {action && !unmatched ? <p>{presetActionReliabilityNote(action, en)}</p> : null}
                    <p>{en ? "References" : "Referenties"}: {refs.length ? refs.map((item) => item.fileName).join(" · ") : (en ? "none yet" : "nog geen")}</p>
                    {refs.length ? (
                      <div className="s2-picks">
                        {refs.map((item) => (
                          <div key={`${item.assetId}-${item.role}`}>
                            {item.previewUrl && item.kind !== "audio" ? <img src={studioLibraryThumbUrl(item.previewUrl) ?? item.previewUrl} alt="" style={{ width: 72, height: 72, objectFit: "contain", borderRadius: 8 }} /> : null}
                            <span>{item.fileName} · {item.state}</span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <p>{en ? "Price" : "Prijs"}: {proposal?.totalKnown ? proposal.totalHc : (plan.livePriceHc ?? plan.preset.checkoutHc ?? "—")} HC</p>
                    <p className="s2-muted">{en
                      ? "Your video, your creativity. After production you can adjust available texts, music and edit settings at no extra HC. You only pay extra HC for new AI generation."
                      : "Jouw video, jouw creativiteit. Pas na productie kosteloos teksten, muziek en beschikbare montage-instellingen aan. Je betaalt alleen extra HC voor nieuwe AI-generatie."}</p>
                  </div>
                );
              })()}
              {presetPick ? (
                <LibraryPicker
                  role={presetPick === "clothing" ? "CLOTHING_REFERENCE" : "ENVIRONMENT_REFERENCE"}
                  locale={locale}
                  onClose={() => setPresetPick(null)}
                  acceptItem={(item) => item.kind === "image"}
                  onUse={(item: LibraryItem) => {
                    const role = presetPick === "clothing" ? "outfit" : "reference";
                    setChatMedia((current) => current.some((row) => row.assetId === item.id && row.role === role) ? current : [...current, {
                      assetId: item.id, role, fileName: item.name, kind: "image",
                      mimeType: item.mimeType ?? "image/jpeg", durationSeconds: null,
                      previewUrl: item.previewUrl, progress: 100, state: "ready",
                    }]);
                    setPresetPick(null);
                  }}
                />
              ) : null}
            </section>
          ) : null}
          {proposal && plan?.chatTurn?.readyForProposal !== false ? <>
          <details className="s2-chat-advanced">
            <summary>{en ? "Proposals, checks and costs" : "Voorstellen, controles en kosten"}</summary>
          {plan?.conversation && !plan?.preset ? (
            <section className="s2-director-cards" aria-label={en ? "Director proposals" : "Voorstellen van de regisseur"}>
              {plan.conversation.cards.map((item) => (
                <article className="s2-director-card" key={item.id}>
                  <strong>{item.title}</strong>
                  <p className="s2-muted">{item.body}</p>
                  <div className="s2-actions">
                    <button type="button" className="s2-quiet" onClick={() => {
                      if (item.kind === "conversion" && plan.conversation?.conversion.requested) {
                        if (!confirmed) {
                          setProductNote(en ? "Keep the proposal first. Portrait conversion starts only after that approval." : "Houd het voorstel eerst aan. De portretconversie start pas daarna.");
                          setFollowUp(`${item.acceptLabel}: ${item.title}`);
                          return;
                        }
                        const conversionMessage = latestStyleConversionRequest(messages.join("\n"));
                        const named = styleConversionTargets(conversionMessage, plan.memory?.characters ?? []);
                        const fallbackId = proposal.referencesReceived.find((ref) => ref.kind === "character")?.id
                          ?? plan.memory?.characters.find((row) => row.name === plan.conversation?.conversion.characterName)?.id;
                        const targets = named.length ? named : fallbackId ? [{ id: fallbackId, name: plan.conversation.conversion.characterName ?? "" }] : [];
                        void Promise.all(targets.map((character) => fetch("/api/studio/characters/style-variant", {
                          method: "POST",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({
                            characterId: character.id,
                            message: conversionMessage,
                            toStyle: plan.conversation?.conversion.toStyle,
                            confirmed: confirmed,
                          }),
                        }).then((response) => response.json()))).then((bodies: Array<{ ok?: boolean; variantName?: string; previewUrl?: string | null; paidGenerationStarted?: boolean; portraitConverted?: boolean; hcConsumed?: number }>) => {
                          const saved = bodies.filter((body) => body.ok);
                          const ready = saved.filter((body) => body.portraitConverted || body.paidGenerationStarted);
                          const paid = saved.filter((body) => body.paidGenerationStarted);
                          const hc = paid.reduce((sum, body) => sum + (body.hcConsumed ?? 0), 0);
                          const previews = ready.map((body) => body.previewUrl).filter((url): url is string => Boolean(url));
                          if (previews.length) {
                            setChatPreviewUrls(previews);
                            setChatVideoUrl(previews[0] ?? "");
                          }
                          setProductNote(saved.length
                            ? (ready.length
                              ? (en ? `Photoreal variants ready for review: ${ready.map((body) => body.variantName).join(", ")}. ${hc} HC.` : `Fotorealistische varianten klaar voor beoordeling: ${ready.map((body) => body.variantName).join(", ")}. ${hc} HC.`)
                              : (en ? `Variant ${saved.map((body) => body.variantName).join(", ")} is saved. Paid portrait conversion has not started.` : `Variant ${saved.map((body) => body.variantName).join(", ")} is opgeslagen. De betaalde portretconversie is niet gestart.`))
                            : (en ? "The variant could not be saved." : "De variant kon niet worden opgeslagen."));
                        }).catch(() => setProductNote(en ? "The variant could not be saved." : "De variant kon niet worden opgeslagen."));
                      }
                      setFollowUp(`${item.acceptLabel}: ${item.title}`);
                    }}>{item.acceptLabel}</button>
                    <button type="button" className="s2-quiet" onClick={() => setFollowUp(`${item.adjustLabel}: ${item.title}`)}>{item.adjustLabel}</button>
                    <button type="button" className="s2-quiet" onClick={() => setFollowUp(`${item.rejectLabel}: ${item.title}`)}>{item.rejectLabel}</button>
                  </div>
                </article>
              ))}
            </section>
          ) : null}
          {plan?.conversation?.qc.length ? (
            <ul className="s2-qc-list" aria-label={en ? "Quality notes" : "Kwaliteitsnotities"}>
              {plan.conversation.qc.map((item) => (
                <li key={item.id}>
                  <strong>{item.kind === "measured" ? (en ? "Measured" : "Vastgesteld") : item.kind === "suspicion" ? (en ? "Suspicion" : "Vermoeden") : (en ? "Manual check" : "Handmatige controle")}</strong>
                  <p className="s2-muted">{item.note}</p>
                  <p>{item.repair}{item.hc == null ? "" : ` · ${item.hc} HC`}</p>
                </li>
              ))}
            </ul>
          ) : null}
          {plan?.memory?.characters.length ? (
            <p className="s2-muted">{en ? "Available characters" : "Beschikbare personages"}: {plan.memory.characters.map((item) => item.name).join(", ")}</p>
          ) : null}
          </details>
          {productChoices}
          {!chatVideoUrl ? <section className="s2-price-card" aria-label={en ? "Price estimate" : "Prijsinschatting"}>
            <strong>{studioReplies.includes(proposal.summary) ? (en ? "Production proposal" : "Productievoorstel") : proposal.summary}</strong>
            <p className="s2-muted">
              {en
                ? `${proposal.shots.length || proposal.scenes.length} scenes · ${proposal.seconds ?? "—"} s · ${proposal.aspect ?? "—"} · ${plan?.insight?.resolution ?? "—"}`
                : `${plan?.preset ? 1 : (proposal.shots.length || proposal.scenes.length)} ${plan?.preset ? "scène" : "scènes"} · ${plan?.preset?.seconds ?? proposal.seconds ?? "—"} s · ${proposal.aspect ?? (plan?.preset ? (en ? "source photo" : "bronfoto") : "—")} · ${plan?.insight?.resolution ?? "1080p"}`}
            </p>
            <p className="s2-muted">
              {en
                ? `Pictures ${plan?.insight?.imagesNeeded ?? 0} · voices ${plan?.insight?.voicesNeeded ?? 0} · lip-sync ${plan?.insight?.lipsyncNeeded ?? 0}`
                : `Beelden ${plan?.insight?.imagesNeeded ?? 0} · stemmen ${plan?.insight?.voicesNeeded ?? 0} · lipsync ${plan?.insight?.lipsyncNeeded ?? 0}`}
            </p>
            {(plan?.insight?.reused.length ?? 0) > 0 ? (
              <p className="s2-muted">{en ? "Existing files are reused. Those lines stay 0 HC." : "Bestaande bestanden worden hergebruikt. Die regels blijven 0 HC."}</p>
            ) : null}
            <p>
              {proposal.totalKnown
                ? (en ? `${proposal.totalHc} HC needed` : `${proposal.totalHc} HC nodig`)
                : shieldedQuoteHc != null
                  ? (en ? `${shieldedQuoteHc} HC needed for a normal customer. This test does not debit HC.` : `${shieldedQuoteHc} HC nodig voor een normale klant. Deze test schrijft geen HC af.`)
                  : (en ? "Total waits until every necessary part has a live price." : "Het totaal wacht tot elk noodzakelijk onderdeel een live prijs heeft.")}
            </p>
            {shieldedQuoteNote ? <p className="s2-muted">{shieldedQuoteNote}</p> : null}
            <p className="s2-muted">
              {typeof plan?.availableHc === "number"
                ? (en
                  ? `Balance ${plan.availableHc} HC${proposal.totalKnown ? ` · after production ${plan.availableHc - proposal.totalHc} HC` : ""}`
                  : `Saldo ${plan.availableHc} HC${proposal.totalKnown ? ` · na productie ${plan.availableHc - proposal.totalHc} HC` : ""}`)
                : (en ? "Sign in to see your HC balance." : "Log in om je HC-saldo te zien.")}
            </p>
            {plan?.insight?.insufficientBalance ? (
              <div className="s2-note">
                <p>{en ? "This balance is not enough. Nothing is reserved." : "Dit saldo is niet genoeg. Er is niets gereserveerd."}</p>
                <Link className="s2-quiet" href={`/pricing?lang=${locale}`} prefetch={false}>
                  {en ? "View and buy HC packs" : "Bekijk en koop HC-pakketten"}
                </Link>
              </div>
            ) : null}
            <p className="s2-muted">{en ? "A chat message never spends HC. Production starts only after you confirm." : "Een chatbericht verbruikt nooit HC. Productie start pas na jouw bevestiging."}</p>
          </section> : null}
          <details className="s2-chat-advanced">
            <summary>{en ? "▸ Costs and technical details" : "▸ Kosten en technische details"}</summary>
          {proposal.interpretation ? <p>{proposal.interpretation.summary}</p> : null}
          <p>{proposal.direction.sentence}</p>
          <p>{proposal.production.sentence}</p>
          {proposal.style.length > 0 ? <p>{proposal.style.join(" · ")}</p> : null}
          {selection?.id === "local-episode-onder-de-lampen" ? (
            <p>Versie 4 duurt 46,19 seconden. Versie 3 blijft 42,80, versie 2 blijft 42,20 en versie 1 blijft 41,08. Een oudere planning van 29 seconden is geen meting.</p>
          ) : proposal.seconds ? <p>{en ? `${proposal.seconds} seconds` : `${proposal.seconds} seconden`}</p> : null}
          {proposal.aspect ? <p>{proposal.aspect}</p> : null}
          {proposal.lines.length > 0 ? (
            <ul>
              {proposal.lines.map((line) => (
                <li key={`${line.speaker}-${line.text}`}><strong>{line.speaker}.</strong> {line.text}</li>
              ))}
            </ul>
          ) : null}
          {proposal.shots.length > 0 ? (
            <ol>
              {proposal.shots.map((shot) => (
                <li key={shot.id}>
                  <strong>{shot.title}</strong>
                  {` · ${shot.seconds}s`}
                  {shot.camera ? ` · ${shot.camera}` : ""}
                  {shot.speech ? ` · “${shot.speech}”` : ""}
                  {` · ${shot.gaze}`}
                </li>
              ))}
            </ol>
          ) : (
            <ol>
              {proposal.scenes.map((scene) => (
                <li key={scene}>{scene}</li>
              ))}
            </ol>
          )}
          <p>
            <Link href="/studio/app/library/personages">{en ? "Choose a character" : "Kies een personage"}</Link>
            {" · "}
            <Link href="/studio/app/library/personages/new">{en ? "New character" : "Nieuw personage"}</Link>
            {" · "}
            <Link href="/studio/app/library/media">{en ? "Add a photo, video or logo" : "Foto, video of logo toevoegen"}</Link>
            {" · "}
            <Link href="/studio/app/library/audio">{en ? "Voices and music" : "Stemmen en muziek"}</Link>
            {" · "}
            <Link href="/studio/app/library/plaatsen">{en ? "Locations" : "Locaties"}</Link>
          </p>
          {proposal.episode && selection?.id !== "local-episode-onder-de-lampen" ? (
            <section>
              <h2>{proposal.episode.title}</h2>
              <ul>
                {proposal.episode.reused.map((item) => <li key={item}>{item}</li>)}
              </ul>
              <ul>
                {proposal.episode.continuity.map((item) => <li key={item}>{item}</li>)}
              </ul>
              <p>{proposal.episode.costNote}</p>
              <ul>
                {proposal.episode.payloads.map((item) => (
                  <li key={`${item.shotId ?? item.endpoint}-${item.action ?? item.endpoint}`}>{`${item.provider} ${item.endpoint} ${item.model} ${item.resolution}. ${en ? "Not sent." : "Niet verzonden."}`}</li>
                ))}
              </ul>
            </section>
          ) : null}
          {proposal.referencePlan ? (
            <p>{en ? `Photos stay separate: ${proposal.referencePlan.roles.map((role) => role.role).join(", ")}. A missing photo blocks the request.` : `Foto's blijven apart: ${proposal.referencePlan.roles.map((role) => role.role).join(", ")}. Ontbreekt er een foto, dan gaat de aanvraag niet weg.`}</p>
          ) : null}
          <p className="s2-muted">{en ? "Your request stays here when you come back." : "Je opdracht blijft staan als je terugkomt."}</p>
          {proposal.referencesReceived.length > 0 ? (
            <ul className="s2-picks">
              {proposal.referencesReceived.map((ref, index) => (
                <li key={`${ref.id}:${ref.role ?? ""}:${index}`}>
                  <strong>{ref.name || ref.kind}</strong>
                  {ref.segment ? <span> · {en ? "Scene" : "Scène"} {ref.segment} · {ref.kind === "image" && (!ref.role || ref.role === "product" || ref.role === "reference") ? "product" : ref.role === "start" ? (en ? "start frame" : "startbeeld") : ref.role === "middle" ? (en ? "intermediate frame" : "tussenbeeld") : (en ? "end frame" : "eindbeeld")}</span> : null}
                  {ref.role === "edit" ? <span> · {en ? "Video to edit" : "Te bewerken video"}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
          {plan?.loginRequired ? <p className="s2-note">{en ? "Sign in so the selected files can be checked. They were not used." : "Log in zodat de gekozen bestanden gecontroleerd kunnen worden. Ze zijn niet gebruikt."}</p> : null}
          {(plan?.rejected.length ?? 0) > 0 && !plan?.loginRequired ? <p className="s2-note">{en ? "A selected file is not yours and was left out." : "Een gekozen bestand is niet van jou en is weggelaten."}</p> : null}
          {proposal.questions.length > 0 ? (
            <ul>
              {proposal.questions.map((question) => (
                <li key={question}>{question}</li>
              ))}
            </ul>
          ) : null}
          {!plan?.localMontage ? <><ul>
            {proposal.costs.map((line) => (
              <li key={line.id}>{costLine(line, en)}</li>
            ))}
          </ul>
          <p>{plan?.photoMotionQuote && quotedKey === planKey
            ? (en ? `Final price: ${plan.livePriceHc} HC. Nothing is reserved yet.` : `Definitieve prijs: ${plan.livePriceHc} HC. Er is nog niets gereserveerd.`)
            : proposal.totalKnown ? (en ? `Expected use ${proposal.totalHc} HC. Nothing is reserved.` : `Verwacht verbruik ${proposal.totalHc} HC. Er is niets gereserveerd.`) : (en ? "There is no total yet. A necessary part has no customer price, and a missing price is not counted as zero." : "Er is nog geen totaal. Een noodzakelijk onderdeel heeft geen klantprijs, en een ontbrekende prijs telt niet als nul.")}</p></> : (
            <p>{en ? "Local edit using only your supplied clips and layers: 0 HC. Output: 1080p vertical with Studio branding. Originals are unchanged." : "Lokale montage met alleen je aangeleverde clips en lagen: 0 HC. Uitvoer: verticaal 1080p met Studio-branding. Je originelen blijven ongewijzigd."}</p>
          )}
          {proposal.dryRun ? <p className="s2-muted">{en ? `Prepared request ${proposal.dryRun.motion.model}, ${proposal.dryRun.motion.resolution}, ${proposal.dryRun.motion.duration}s, audio off, then one lip-sync. Not sent.` : `Voorbereide aanvraag ${proposal.dryRun.motion.model}, ${proposal.dryRun.motion.resolution}, ${proposal.dryRun.motion.duration}s, audio uit, daarna één lipsync. Niet verzonden.`}</p> : null}
          <p className="s2-muted">{lookOrder?.ordered
            ? (en ? "The two pictures are already made. Motion, voice and further pictures are not ordered." : "De twee beelden zijn al gemaakt. Beweging, stem en verdere beelden zijn niet besteld.")
            : (en ? "This is a proposal. No provider is called." : "Dit is een voorstel. Er wordt geen provider aangeroepen.")}</p>
          {/nieuwe plaat|niets besteld/.test(`${proposal.summary}\n${readThread().join("\n")}`) ? (
            <p>{(() => {
              const measured = Object.values(MEASURED_CHARACTER_USD);
              const designer = Math.round((measured.reduce((total, value) => total + value, 0) / measured.length) * 10000) / 10000;
              const two = Math.round((designer + MEASURED_CHARACTER_USD.sergio) * 10000) / 10000;
              return en
                ? `Two stills are prepared and not made. Estimated $${two.toFixed(4)}, ceiling $0.80. They replace the character plates already in the episode total. Nothing is ordered.`
                : `Twee stilstaande beelden zijn voorbereid en niet gemaakt. Geschat $${two.toFixed(4)}, plafond $0.80. Ze vervangen de personageplaten die al in het afleveringstotaal zitten. Er is niets besteld.`;
            })()}</p>
          ) : null}
          {plan?.localMontage ? <button className="s2-primary" type="button" disabled={!conceptProjectId || chatBusy || chatSaveError || Boolean(montageJob)} onClick={() => {
            const montage = plan.localMontage;
            if (!montage || !conceptProjectId || chatBusy || chatSaveError || quotedKey !== planKey) return;
            setChatBusy(true);
            void runChatCapabilityTurn({
              capabilityId: "montage_local",
              confirmed: true,
              projectId: conceptProjectId,
              message: montage.message,
              assetIds: montage.videoAssetIds,
              audioAssetIds: montage.audioAssetIds,
            }).then((turn) => {
              if (!turn) return;
              setSimulationNote(turn.reply);
              if (turn.job) {
                setMontageJob(turn.job);
                setChatReviewHref(`/studio/app/projects/${turn.job.projectId}/review`);
              }
            }).finally(() => setChatBusy(false));
          }}>{en ? "Approve and start local edit (0 HC)" : "Bevestig en start lokale montage (0 HC)"}</button> :
          !chatVideoUrl ? <button className="s2-primary" type="button" onClick={() => setConfirmed(true)}>
            {en ? "Keep this proposal" : "Dit voorstel aanhouden"}
          </button> : null}
          {!chatVideoUrl && confirmed && !simulating ? <p>{en ? "The proposal is kept. Confirm the order to start production." : "Het voorstel blijft staan. Bevestig de bestelling om de productie te starten."}</p> : null}
          {simulationNote ? <p role="status">{simulationNote}</p> : null}
          {!selection && !plan?.localMontage && !canStartChatProduction ? <p className="s2-muted">{plan?.executionUnavailable ?? (en
            ? "This is a proposal only. Studio cannot start this exact setup with a verified checkout price from chat."
            : "Dit is alleen een voorstel. Studio kan deze opzet niet vanuit de chat starten met een bevestigde afrekenprijs.")}</p> : null}
          {plan?.runPlan?.simulationReady ? (
            <section>
              <h2>{en ? "Local proof" : "Lokale proef"}</h2>
              <p>{en ? "This is a simulation. Existing stills are assembled. New motion, speech and lip-sync are not generated." : "Dit is een simulatie. Bestaande stilstaande beelden worden gemonteerd. Nieuwe beweging, spraak en lipsync worden niet gegenereerd."}</p>
              <p>{plan.runPlan.commercialBlocked ? plan.runPlan.blockReason : ""}</p>
              <ul>
                {plan.runPlan.shots.map((shot) => (
                  <li key={shot.id}>{`${shot.id} · ${shot.seconds}s · ${shot.camera} · ${shot.speaker ?? (en ? "nobody speaks" : "niemand spreekt")} · ${shot.motion} · ${shot.lipsync} · ${shot.providerCost}`}</li>
                ))}
              </ul>
              <p>{en ? `${plan.runPlan.payloads.length} prepared requests. None sent.` : `${plan.runPlan.payloads.length} voorbereide aanvragen. Geen verzonden.`}</p>
              <button className="s2-primary" type="button" disabled={simulating} onClick={() => void confirmSimulation()}>
                {simulating ? (en ? "Assembling…" : "Bezig met monteren…") : (en ? "Make the local proof" : "Maak de lokale proef")}
              </button>
              {simulationNote ? <p>{simulationNote}</p> : null}
            </section>
          ) : null}
          {localPlan && selection ? (
            <section>
              <h2>{en ? "This edit" : "Deze bewerking"}</h2>
              <p>{localPlan.summary}</p>
              <p>{en ? "Kept:" : "Blijft staan:"} {localPlan.keep.join(", ")}</p>
              <p>{/nieuwe bronplaat|nog niet besteld/.test(editDraft.notes.Regie ?? "")
                ? (en ? "This pose needs a new still. It has no customer price and is not ordered. It is not a free local edit." : "Voor deze houding is een nieuwe bronplaat nodig. Die heeft nog geen klantprijs en is niet besteld. Dit is geen gratis lokale bewerking.")
                : (en ? "Expected cost 0 HC. Nothing is reserved." : "Verwachte kosten 0 HC. Er is niets gereserveerd.")}</p>
              {localPlan.questions.map((question) => <p key={question}>{question}</p>)}
              <label>{en ? "Subtitle" : "Ondertiteling"}<input value={editDraft.subtitle} onChange={(event) => saveDraft({ ...editDraft, subtitle: event.target.value })} /></label>
              <label>{en ? "Website" : "Website"}<input value={editDraft.website} onChange={(event) => saveDraft({ ...editDraft, website: event.target.value })} /></label>
              <label>{en ? "Music volume" : "Muziekvolume"}<input type="range" min={0} max={1} step={0.01} value={editDraft.musicVolume} onChange={(event) => saveDraft({ ...editDraft, musicVolume: Number(event.target.value) })} /></label>
              {localPlan.spokenRequiresGeneration ? <p>{en ? "Changing the spoken line would need a new voice and lip-sync. That request is prepared and is not sent." : "Een andere gesproken zin vraagt nieuwe spraak en lipsync. Die aanvraag is voorbereid en wordt niet uitgevoerd."}</p> : null}
              <button className="s2-primary" type="button" disabled={!localPlan.executable || rendering || /nieuwe bronplaat|nog niet besteld/.test(editDraft.notes.Regie ?? "")} onClick={() => void confirmLocalEdit()}>
                {rendering ? (en ? "Editing…" : "Bezig met monteren…") : (en ? "Make this edit" : "Voer deze bewerking uit")}
              </button>
              {renderNote ? <p>{renderNote}</p> : null}
            </section>
          ) : null}
          </details>
          {chatVideoUrl ? (
            <section className="s2-order-bar" aria-label={en ? "Finished production" : "Afgeronde productie"}>
              <strong>{plan?.preset?.title || (en ? "Your production" : "Jouw productie")}</strong>
              <video controls playsInline src={chatVideoUrl} style={{ width: "100%", maxWidth: 360 }} />
              <p>{en ? `${plan?.preset?.seconds ?? proposal?.seconds ?? 8} seconds · 1080p · version 1` : `${plan?.preset?.seconds ?? proposal?.seconds ?? 8} seconden · 1080p · versie 1`}</p>
              {typeof plan?.livePriceHc === "number" ? <p>{en ? `Charged: ${plan.livePriceHc} HC` : `Afgeschreven: ${plan.livePriceHc} HC`}</p> : null}
              <p>
                {chatReviewHref ? <a href={chatReviewHref}>{en ? "View production" : "Productie bekijken"}</a> : null}
                {" · "}
                <a href={`${chatVideoUrl}${chatVideoUrl.includes("?") ? "&" : "?"}download=1`}>{en ? "Download" : "Downloaden"}</a>
                {chatReviewHref ? <> · <a href={`${chatReviewHref}${chatReviewHref.includes("?") ? "&" : "?"}edit=1`}>{en ? "Edit" : "Bewerken"}</a></> : null}
              </p>
              <p className="s2-muted">{en
                ? "Your video, your creativity. After production you can adjust available texts, music and edit settings at no extra HC. You only pay extra HC for new AI generation."
                : "Jouw video, jouw creativiteit. Pas na productie kosteloos teksten, muziek en beschikbare montage-instellingen aan. Je betaalt alleen extra HC voor nieuwe AI-generatie."}</p>
            </section>
          ) : null}
          {!chatVideoUrl && confirmed && canStartChatProduction && plan?.photoMotionQuote ? <p className="s2-muted">{en
            ? "By ordering you confirm you have permission to animate this photo. HomeCheff Studio processes the photo privately. The video is saved in your account."
            : "Met je bestelling bevestig je dat je deze foto mag animeren. HomeCheff Studio verwerkt de foto privé. De video wordt opgeslagen in jouw account."}</p> : null}
          {!chatVideoUrl && canStartChatProduction ? (
            <div className="s2-order-bar">
              {!confirmed ? (
                <button className="s2-primary" type="button" onClick={() => setConfirmed(true)}>
                  {en ? "Keep this proposal" : "Dit voorstel aanhouden"}
                </button>
              ) : (
                <button className="s2-primary" type="button" disabled={simulating} onClick={() => void startLiveProduction()}>
                  {simulating ? (en ? "Production is running…" : "Productie loopt…") : (plan?.photoMotionQuote || plan?.productQuoteHash)
                    ? (en ? `Order for ${plan.livePriceHc} HC` : `Bestel voor ${plan.livePriceHc} HC`)
                    : (en ? "Start production" : "Start productie")}
                </button>
              )}
            </div>
          ) : null}
          </> : null}
        </>
      ) : null}
      {lookOrder && selection?.id === "local-episode-onder-de-lampen" ? (
        <section>
          <h2>Twee beelden</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
            {lookOrder.plates.map((plate) => (
              <article key={plate.name}>
                <img src={plate.resultUrl || plate.referenceUrl} alt={plate.name} style={{ width: "100%", maxHeight: 280, objectFit: "contain", background: "#d9d3c7" }} />
                <strong>{plate.name}</strong>
                <p>{plate.change}</p>
              </article>
            ))}
          </div>
              <p>{lookOrder.ordered
                ? `De twee varianten zijn gemaakt. Werkelijke kosten $${(lookOrder.providerCostUsd ?? 0).toFixed(4)} van maximaal $${lookOrder.maximumUsd.toFixed(2)}. Er is 0 HC afgeschreven. Er wordt niet opnieuw besteld.`
                : `Verwacht $${lookOrder.expectedUsd.toFixed(4)}. Maximaal $${lookOrder.maximumUsd.toFixed(2)}. Bevestigen maakt één variant per personage. De originelen blijven staan.`}</p>
          {lookOrder.ordered ? (
            <p><Link className="s2-primary" href="/studio/app/beoordeling">Bekijk de varianten</Link></p>
          ) : (
            <button className="s2-primary" type="button" disabled={ordering} onClick={() => void confirmLookOrder()}>
              {ordering ? "Bezig…" : "Bevestig deze twee bewerkingen"}
            </button>
          )}
          {orderNote ? <p>{orderNote}</p> : null}
        </section>
      ) : null}
      {selection?.id === "local-episode-onder-de-lampen" ? (
        <section>
          <StoryboardPlayer
            title="Bekijk je storyboard met geluid"
            beats={LAMP_PREVIEW_BEATS}
            src="/api/studio/customer-speech-order?projectId=local-episode-onder-de-lampen&mix=complete-v4"
            onPropose={(beat) => setFollowUp(`Pas scène ${beat.title} aan: `)}
            layers={productLayout.layers.flatMap((layer) => {
              const item = LAMP_PRODUCTS.find((product) => product.id === layer.id);
              if (!item?.usable || !layer.visible) return [];
              return [{ src: item.src, x: layer.x, h: 0.24 * layer.scale, opacity: layer.opacity }];
            })}
          />
          {productNote ? (
            <p>
              {productNote}
              {" "}
              <button type="button" onClick={() => setNoteHistory((history) => {
                const removed = history.messageCurrent;
                const next = noteUndo(history);
                setProductNote(next.current);
                window.sessionStorage.setItem("hc-continuity-note", next.current);
                if (removed) writeThread(threadAfterUndo(readThread(), removed));
                return next;
              })}>Ongedaan</button>
              {" "}
              <button type="button" onClick={() => setNoteHistory((history) => {
                const restored = history.messageFuture[0] ?? "";
                const next = noteRedo(history);
                setProductNote(next.current);
                window.sessionStorage.setItem("hc-continuity-note", next.current);
                if (restored) writeThread(threadAfterRedo(readThread(), restored));
                return next;
              })}>Opnieuw</button>
            </p>
          ) : productLayout.note ? <p>{productLayout.note}</p> : null}
          <p>{lampReferencePlan().brief} <a href="/studio/app/lagen">Bekijk de beeldproef</a>.</p>
          <p>De verbeterde haarcorrectie is beschikbaar. <a href="/studio/app/vergelijking">Bekijk de vergelijking</a>. Dit storyboard blijft de vorige plaat tonen tot je die kandidaat zelf kiest.</p>
          <p>
            <img src="/api/studio/gemini-opening?file=references/rasta-identity.jpg" alt="Rasta" style={{ width: 120 }} />
            {" "}
            <img src="/api/studio/gemini-opening?file=references/cheff-identity.jpg" alt="CHEFF" style={{ width: 120 }} />
            <br />
            Er is nog geen goedgekeurde foto van deze tuinopening. De plant en de volledige tuin ontbreken nog. Er wordt niets besteld.
          </p>
          {productNote.includes("naast elkaar") ? (
            <p>
              Verwacht ongeveer $0,06 tot $0,12. Maximaal $0,15.
              {" "}
              <button type="button" disabled>Al gemaakt</button>
              {repairNote ? ` ${repairNote}` : ""}
            </p>
          ) : null}
          {productNote.includes("opnieuw gemaakt") ? (
            <p>
              Verwacht ongeveer $0,06 tot $0,12. Maximaal $0,15.
              {" "}
              <button type="button" disabled>Al gemaakt</button>
              {sceneNote ? ` ${sceneNote}` : ""}
            </p>
          ) : null}
          {productNote.includes("vijf grote planten") && !productNote.includes("opnieuw gemaakt") ? (
            <p>
              Verwacht $0,04 tot $0,05. Maximaal $0,10.
              {" "}
              <button type="button" disabled>Al gemaakt</button>
              {plantNote ? ` ${plantNote}` : ""}
            </p>
          ) : null}
          {productNote.includes("accessoire in het haar") ? (
            <p>
              Verwacht $0,04 tot $0,09. Het plafond van deze ene proef is $0,10.
              {" "}
              <button type="button" disabled={geminiBusy} onClick={() => void confirmGeminiHair()}>{geminiBusy ? "Bezig…" : "Voer deze haarbewerking uit"}</button>
              {geminiNote ? ` ${geminiNote}` : ""}
            </p>
          ) : null}
          <p><a href="/studio/app/vergelijking">Beeldvergelijking</a></p>
          <p>Versie 4 duurt 46,19 seconden. Versies 3, 2 en 1 blijven bewaard.</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
            {lampStoryboard().map((frame) => (
              <article key={frame.id}>
                {frame.imageUrl ? <a href={frame.imageUrl} target="_blank" rel="noreferrer"><img src={frame.imageUrl} alt={frame.imageLabel} style={{ width: "100%", maxHeight: 220, objectFit: "contain", background: "#d9d3c7" }} /></a> : <p>{frame.imageLabel}</p>}
                <strong>{frame.title}</strong>
                <p>{frame.text}</p>
                {frame.spoken ? <p>{frame.spoken}</p> : null}
                <p>{`${frame.place} · ${frame.seconds} · ${frame.sound}`}</p>
              </article>
            ))}
          </div>
          <h2>Audiovoorstel</h2>
          <p>{speechReady === null
            ? ""
            : speechReady.mixes.includes("complete-v4")
            ? "Versie 4 duurt 46,19 seconden. Versie 3 blijft 42,80, versie 2 blijft 42,20 en versie 1 blijft 41,08. Elf regels zijn actief."
            : speechReady.mixes.includes("complete-v3")
              ? "Versie 3 duurt 42,80 seconden."
              : "De nieuwste montage is nog niet beschikbaar."}</p>
          <p>Ondertitel van Sergio: “Nee, broer… gaan we niet doen.”</p>
          {speechReady && correctionReady && correction && speechReady.performance.length === 0 ? (
            <div>
              <p>{`Drie stemcorrecties staan klaar voor één bevestiging. Geraamd $${correction.costUsd.toFixed(4)}, maximaal $0,05. De vorige toestemming is gebruikt. Er is nog niets besteld.`}</p>
              <ul>
                {correction.takes.map((take) => <li key={take.lineId}>{`${take.speakerId}: ${take.text} Ondertitel: ${take.subtitle}. ${take.note}`}</li>)}
              </ul>
              <p>{correction.pronunciation}</p>
              <p>{`Muziek en hakken blijven: ${correction.kept.join(", ")}.`}</p>
              <button className="s2-primary" type="button" disabled={speechBusy} onClick={() => void confirmPerformance(latestMessage)}>
                {speechBusy ? "Bezig…" : "Bevestig deze drie stemcorrecties"}
              </button>
            </div>
          ) : null}
          {wireQuote ? (
            <div>
              <p>{`Twee extra stemregels staan klaar. Geraamd $${wireQuote.costUsd.toFixed(4)}. Er is niets besteld. Hiervoor is een aparte toestemming nodig.`}</p>
              <ul>
                {wireQuote.lines.map((line) => <li key={line.speakerId}>{`${line.speakerId}: ${line.text} ${line.note}`}</li>)}
              </ul>
            </div>
          ) : null}
          {speechNote ? <p>{speechNote}</p> : null}
          {speechReady?.mixes.includes("complete-v4") || speechReady?.mixes.includes("complete-v3") ? (
            <div>
              {speechReady.mixes.includes("complete-v4") ? <p>Versie 4, 46,19 seconden<audio controls preload="none" src="/api/studio/customer-speech-order?projectId=local-episode-onder-de-lampen&mix=complete-v4" /></p> : null}
              {(speechReady.wire ?? []).map((line) => (
                <p key={line.lineId}>{`${line.speakerName}: ${line.text}`}<audio controls preload="none" src={`/api/studio/customer-speech-order?projectId=local-episode-onder-de-lampen&revision=3&line=${line.lineId}`} /></p>
              ))}
              <p>Versie 3, 42,80 seconden<audio controls preload="none" src="/api/studio/customer-speech-order?projectId=local-episode-onder-de-lampen&mix=complete-v3" /></p>
              <p>Versie 2, 42,20 seconden<audio controls preload="none" src="/api/studio/customer-speech-order?projectId=local-episode-onder-de-lampen&mix=complete-v2" /></p>
              <p>Versie 1, 41,08 seconden<audio controls preload="none" src="/api/studio/customer-speech-order?projectId=local-episode-onder-de-lampen&mix=complete" /></p>
              {(speechReady.performance ?? []).map((line) => (
                <p key={line.lineId}>{`${line.speakerName}: ${line.text}`}<audio controls preload="none" src={`/api/studio/customer-speech-order?projectId=local-episode-onder-de-lampen&revision=2&line=${line.lineId}`} /></p>
              ))}
              <p>Opening met hoorbare hakken<audio controls preload="none" src="/api/studio/customer-speech-order?projectId=local-episode-onder-de-lampen&mix=opening-heels" /></p>
              <p>Overgang naar het atelier<audio controls preload="none" src="/api/studio/customer-speech-order?projectId=local-episode-onder-de-lampen&mix=atelier-transition" /></p>
              <p>Punchline met gesproken merkafsluiting<audio controls preload="none" src="/api/studio/customer-speech-order?projectId=local-episode-onder-de-lampen&mix=punchline-v2" /></p>
              <p>Nieuwe montage via een telefoonluidspreker<audio controls preload="none" src="/api/studio/customer-speech-order?projectId=local-episode-onder-de-lampen&mix=phone-v2" /></p>
              <details>
                <summary>Andere voorbeelden</summary>
                {speechReady.mixes.filter((mix) => !["complete-v4", "complete-v3", "complete-v2", "complete"].includes(mix)).map((mix) => (
                  <p key={mix}>{MIX_LABELS[mix] ?? mix}<audio controls preload="none" src={`/api/studio/customer-speech-order?projectId=local-episode-onder-de-lampen&mix=${mix}`} /></p>
                ))}
                {speechReady.records.map((line) => (
                  <p key={line.lineId}>{`${line.speakerName}: ${line.text}`}<audio controls preload="none" src={`/api/studio/customer-speech-order?projectId=local-episode-onder-de-lampen&line=${line.lineId}`} /></p>
                ))}
              </details>
            </div>
          ) : null}
          <p>{openingPreview().note}</p>
          <audio controls preload="none" src={openingPreview().url} />
          <p>{lampCoverage().find((line) => line.id === activeLine)?.text}</p>
          <details>
            <summary>Handmatig aanpassen</summary>
            {lampCoverage().map((line) => (
              <button key={line.id} type="button" onClick={() => setActiveLine(line.id)}>{`${line.speaker}: ${line.text}`}</button>
            ))}
            <label>
              Muziekvolume
              <input type="range" min={0} max={1} step={0.01} value={musicVolume} onChange={(event) => setMusicVolume(Number(event.target.value))} />
            </label>
            <p>{`Muziekvolume ${musicVolume.toFixed(2)}. Een volume wijzigt geen stem.`}</p>
          </details>
          <h2>Tuinherstel</h2>
          <p>De ontmoeting met DESIGNER kostte $0,0889 van maximaal $0,12. Er is niet opnieuw besteld.</p>
          <p>Op de waterplaat staan zes planttoppen, tot de knie. De ontmoetingsplaat toont Rasta, CHEFF en DESIGNER, met de gieter op het gras. De vijf planten ontbreken daar, en het gekleurde mutsje zit nog in Rasta&apos;s haar.</p>
          <h2>Begroting</h2>
          <p>{`Oorspronkelijk $${recommendedLampBudget().totalUsd.toFixed(2)}: ${recommendedLampBudget().motionRequests} bewegingen, ${recommendedLampBudget().lipsyncRequests} lipsyncs, ${recommendedLampBudget().imageRequests} beelden.`}</p>
          {visuals ? (
            <>
              <p>Al gemaakt: stemmen en vier scèneplaten, samen $0,67787. Deze fase kostte $0,2770 van maximaal $0,80. Beweging en lipsync zijn niet besteld. De bedragen hieronder zijn de eerdere bewegingsraming, geen nieuwe bestelling en geen HC-prijs.</p>
              <p>{`Efficiënt $${(visuals.paidUsd + visuals.efficient.remainingUsd).toFixed(2)}: ${visuals.efficient.motionRequests} bewegingen, ${visuals.efficient.motionSeconds} seconden, ${visuals.efficient.lipsyncBlocks} lipsyncs. Aanbevolen $${(visuals.paidUsd + visuals.recommended.remainingUsd).toFixed(2)}: ${visuals.recommended.motionRequests} bewegingen, ${visuals.recommended.motionSeconds} seconden, ${visuals.recommended.lipsyncBlocks} lipsyncs. Uitgebreid $${(visuals.paidUsd + visuals.extended.remainingUsd).toFixed(2)}. Eén herstelronde $${(visuals.paidUsd + visuals.recommended.remainingUsd + visuals.oneRepairUsd).toFixed(2)}. Twee $${(visuals.paidUsd + visuals.recommended.remainingUsd + visuals.twoRepairsUsd).toFixed(2)}. Een volgende aflevering met hergebruik $${visuals.recurringUsd.toFixed(2)}.`}</p>
              <details>
                <summary>Shotlijst van de aanbevolen uitvoering</summary>
                <ul>
                  {visuals.recommended.shots.map((shot) => (
                    <li key={shot.id}>{`${shot.audioStart.toFixed(1)}–${shot.audioEnd.toFixed(1)}s ${shot.place}. ${shot.action} Mond: ${shot.mouth === "visible" ? "zichtbaar" : "niet het onderwerp"}. Beweging ${shot.motionSeconds}s. Lipsync ${shot.lipsyncBlocks}. ${shot.newPlate ? `Nieuwe plaat: ${shot.plate}` : "Geen nieuwe plaat."} ${shot.reason}`}</li>
                  ))}
                </ul>
              </details>
            </>
          ) : null}
          <p>{speechReady
            ? "Versie 4 duurt 46,19 seconden. De reggae stopt op TWINTIG en opnieuw bij Sergio, en komt daarna terug. Na de punchline zit 1,5 seconde stilte."
            : `Geplande audioklok ${plannedAudioClock().plannedSeconds} seconden, waarvan ${plannedAudioClock().silenceSeconds} seconde stilte en ${plannedAudioClock().walkSeconds} seconden lopen. Nog niet gemeten.`}</p>
          <details>
            <summary>Bestellijst, geluid en de eerdere telling</summary>
            <p>De lijst hieronder is de eerdere bestelling, met een beweging per zin. De geoptimaliseerde telling hierboven gebruikt 8 lipsyncs en 6 scèneplaten. De effen personageplaten zijn geen bron voor een tuin- of ateliermovement.</p>
            <ul>
              {recommendedLampOrders().filter((order) => order.kind !== "lipsync").map((order) => (
                <li key={order.id}>{`${order.scene}: ${order.purpose} ${order.provider} ${order.model}, ${order.seconds || "plaat"} ${order.unit}. ${order.usd == null ? "geblokkeerd" : `$${order.usd.toFixed(4)}`}.`}</li>
              ))}
            </ul>
            <p>{`Binnen en CC0: ${collectedEffects().map((effect) => `${effect.name} van ${effect.maker}, ${effect.license}`).join("; ")}.`}</p>
            <p>{`Nog ontbrekend: ${STILL_MISSING_EFFECTS.join(", ")}.`}</p>
            {SOUND_PREVIEW.map((sound) => (
              <p key={sound.id}>{sound.label}<audio controls preload="none" src={sound.url} /></p>
            ))}
            <p>{`De eerdere telling klopt rekenkundig: efficiënt $${preliminaryShotBudget().efficient.toFixed(5)}, aanbevolen $${preliminaryShotBudget().recommended.toFixed(5)}, uitgebreid $${preliminaryShotBudget().extended.toFixed(5)}. Die aantallen zijn niet de bestellijst.`}</p>
          </details>
        </section>
      ) : null}
      <form className="s2-field s2-proposal-composer" onSubmit={addFollowUp}>
        <textarea
          value={followUp}
          onChange={(event) => setFollowUp(event.target.value)}
          aria-label={en ? "Message to Studio" : "Bericht aan Studio"}
          placeholder={en ? "Reply, ask a question, or change the proposal" : "Antwoord, stel een vraag of wijzig het voorstel"}
          style={{ minHeight: 72, border: "1px solid var(--line)", borderRadius: 16, padding: 12, background: "var(--surface)" }}
        />
        <StudioChatAddMenu
          en={en}
          items={chatMedia}
          onItems={setChatMedia}
          onNote={setProductNote}
          preferredImageRole={(() => {
            const recipe = plan?.preset?.id ? studioPresetRecipe(plan.preset.id) : null;
            if (!recipe) return undefined;
            const choices = readPresetChoices(recipe, messages);
            if (choices.clothing === "own") return "outfit";
            if (choices.venue === "own") return "reference";
            return undefined;
          })()}
        />
        {chatMedia.some((item) => item.kind === "video") ? (
          <small>{en
            ? "Clips follow attachment order. For separate tracks, add a line such as “Audio 1: muziek”. Use only media you have permission to edit and export."
            : "Clips volgen de volgorde van de bijlagen. Geef losse sporen per regel op, bijvoorbeeld ‘Audio 1: muziek’. Gebruik alleen materiaal dat je mag bewerken en exporteren."}</small>
        ) : null}
        <button className="s2-primary" type="submit" disabled={chatBusy || chatSaveError || !followUp.trim()}>{en ? "Send" : "Stuur"}</button>
      </form>
    </main>
  );
}
