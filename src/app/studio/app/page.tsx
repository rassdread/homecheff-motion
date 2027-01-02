"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { LibraryPicker, clearHomePick, replaceHomePick } from "@/components/studio-2/library-view";
import { setActiveLocale } from "@/i18n";
import { useLocale } from "@/i18n/client";
import { fetchAuthSessionJson } from "@/lib/auth-session-client";
import { studioLibraryMediaEditorHref } from "@/lib/studio-2-access";
import {
  itemFitsRole,
  STUDIO_HOME_PICKS_KEY,
  STUDIO_HOME_PROMPT_KEY,
  homePromptStorageKey,
  type LibraryItem,
  type LibraryPick,
  type StudioAssetRole,
} from "@/lib/studio-2-library";
import { customerProjectCard, customerProjectStatus } from "@/lib/studio-2-customer-status";
import { productCommercialRequest, appendCustomerThread, customerChatDestination, customerThreadStorageKey, parseCustomerThread, STUDIO_CUSTOMER_THREAD_KEY } from "@/lib/studio-2-customer-intent";
import { composeCustomerMessage, draftKey, emptyDraft, formatClock, parseDraft, recordedSpeechDrift, STUDIO_FEED_SCROLL_KEY, STUDIO_SELECTION_KEY, undoProductionDraft, type CustomerDraft } from "@/lib/studio-2-customer-draft";
import { applyTurnToDraft, interpretationRoute, planCustomerTurn } from "@/lib/studio-2-customer-ai";
import { isEventSoundInstruction } from "@/lib/studio-event-sfx";
import { isMusicVolumeInstruction } from "@/lib/studio-music-intent";
import { isStyleInstruction } from "@/lib/studio-live-style-edit";
import { parseLiveCaptionEdit } from "@/lib/studio-live-caption-revision";
import { parseLiveTimelineEdit } from "@/lib/studio-live-timeline-edit";
import { attachmentFromName, customerRoleLabel, fileSupport, type ChatAttachment } from "@/lib/studio-2-customer-files";
import { parseCustomerMemory, storeScenarios, STUDIO_CUSTOMER_MEMORY_KEY, type CustomerMemory } from "@/lib/studio-2-customer-memory";
import type { SeriesMemory } from "@/lib/studio-2-series";
import { applySharedEdit } from "@/lib/studio-customer-edit";
import { STUDIO_FILM_CONCEPT_KEY, filmConcept } from "@/lib/studio-film-concept";
import { readTikTokMusicIntent } from "@/lib/tiktok/music-intent";
import { useTikTokInternalAccess } from "@/components/studio-2/use-tiktok-internal-access";
import { StudioMusicCard } from "@/components/studio-2/studio-music-card";
import { musicCardPrompt, readRememberedMusic, rememberMusicConceptId, rememberSelectedMusic, selectedMusicFromLibrary, selectedMusicFromTikTok, type SelectedMusic } from "@/lib/studio-selected-music";
import { marketplacePromptHint, mayUseMarketplaceItem, type MarketplaceItem } from "@/lib/studio-homecheff-marketplace";
import { studioPresetCards } from "@/lib/studio-preset-catalog";
import { studioPresetProposalHref } from "@/lib/studio-preset-chat-handoff";
import { studioPresetIsComingSoon } from "@/lib/studio-preset-proposal";
import { studioLibraryThumbUrl } from "@/lib/studio-library-thumb";
import { planChatDirectorTurn } from "@/lib/studio-chat-director";
import { runChatCapabilityTurn } from "@/lib/studio-chat-capability-client";
import { chatMediaKind, readChatMedia, requestsLocalMontage, writeChatMedia } from "@/lib/studio-chat-media";
import { uploadStudioLibraryMedia } from "@/lib/studio-chat-upload";
import { LocalMontageProgress } from "./local-montage-progress";
import { studioEditorUrl } from "@/lib/studio-production-editor";
import type { LocalMontageJobStatus } from "@/lib/studio-local-montage-status";
import { bindStudioOwnerId, chatDraftStorageKey, currentChatDraftScope, draftFromConversation, ensureProductionSessionId, filledTemplateHref, readActiveChatDraft, rememberActiveChatDraft, startFreshProductionSession, studioChatSessionKey } from "@/lib/studio-chat-production-draft";
import { resolveRegenFreedom, type RegenFreedomMode } from "@/lib/studio-regen-freedom";
import { commercialProfileForOwner, customerCommercialProfile, HOMECHEFF_SERIES_COMMERCIAL_PROFILE, type CommercialProfile } from "@/lib/studio-commercial-roles";
import { STUDIO_PUBLIC_CHAT_PROPOSAL, STUDIO_PUBLIC_CHAT_RETURN_TO, takePublicChatDraft } from "@/lib/studio-public-chat-handoff";

type Project = {
  id: string;
  title: string | null;
  status: string;
  sourceProjectId?: string | null;
  sceneDecision?: string | null;
  previewUrl?: string | null;
  previewKind?: "image" | "video" | null;
  videoUrl?: string | null;
  updatedAt?: string;
  versionId?: string | null;
  versionNumber?: number | null;
  separateAudio?: boolean;
  bakedText?: boolean;
  spoken?: string;
  recordedSpoken?: string;
  subtitle?: string;
  website?: string;
  musicVolume?: number;
  textSize?: number;
  textX?: number;
  textY?: number;
  versions?: Array<{ id: string; number: number; url: string | null; cleanUrl?: string | null; note?: string | null }>;
  cues?: Array<{ start: number; length: number; caption: string }>;
  durationSeconds?: number | null;
  posterUrl?: string | null;
  recovery?: "full" | "partial" | "export-only";
  editability?: "full" | "partial" | "flat";
  tracks?: Array<{ kind: string; label: string; separate: boolean }>;
  stems?: { picture: string; voice: string; music: string; sfx?: string; logo?: string } | null;
  bundleName?: string | null;
  bundleKey?: string | null;
  series?: SeriesMemory | null;
};

type Selection = {
  id: string;
  title: string;
  versionId: string | null;
  versionNumber: number | null;
  previewUrl: string | null;
  previewKind: "image" | "video" | null;
  videoUrl: string | null;
  cleanUrl?: string | null;
  separateAudio?: boolean;
  bakedText?: boolean;
  stems?: { picture: string; voice: string; music: string; sfx?: string; logo?: string } | null;
};

const NOTE_FIELDS: { id: string; nl: string; en: string; when: "edit" | "always" }[] = [
  { id: "Personages", nl: "Personages", en: "Characters", when: "always" },
  { id: "Stemmen", nl: "Stemmen", en: "Voices", when: "always" },
  { id: "Referenties", nl: "Referentiebeelden", en: "Reference photos", when: "always" },
  { id: "Kleding", nl: "Kleding", en: "Clothing", when: "always" },
  { id: "Locaties", nl: "Locaties", en: "Locations", when: "always" },
  { id: "Camera", nl: "Camera", en: "Camera", when: "always" },
  { id: "Beweging", nl: "Beweging", en: "Movement", when: "always" },
  { id: "Emotie", nl: "Emotie", en: "Emotion", when: "always" },
  { id: "Scenario", nl: "Scenario", en: "Scenario", when: "always" },
  { id: "Dialogen", nl: "Dialogen", en: "Dialogue", when: "always" },
  { id: "Muziek", nl: "Muziek", en: "Music", when: "always" },
  { id: "Geluidseffecten", nl: "Geluidseffecten", en: "Sound effects", when: "always" },
  { id: "Stijl", nl: "Visuele stijl", en: "Visual style", when: "always" },
  { id: "Uitspraak", nl: "Uitspraak", en: "Pronunciation", when: "edit" },
  { id: "Geluid", nl: "Achtergrondgeluid", en: "Background sound", when: "edit" },
  { id: "Scènes", nl: "Scènes", en: "Scenes", when: "edit" },
  { id: "Logo", nl: "Logo", en: "Logo", when: "edit" },
  { id: "Eindkaart", nl: "Eindkaart", en: "End card", when: "edit" },
  { id: "Formaat", nl: "Formaat", en: "Format", when: "always" },
  { id: "Studio-vermelding", nl: "Studio-vermelding", en: "Studio credit", when: "always" },
];

const MANUAL_GROUPS: { id: string; nl: string; en: string; notes: string[] }[] = [
  { id: "text", nl: "Tekst en ondertiteling", en: "Text and subtitles", notes: ["Dialogen", "Uitspraak", "Scenario"] },
  { id: "picture", nl: "Beeld en scènes", en: "Picture and scenes", notes: ["Scènes", "Referenties", "Camera", "Beweging", "Stijl", "Locaties"] },
  { id: "people", nl: "Personages en stemmen", en: "Characters and voices", notes: ["Personages", "Stemmen", "Kleding", "Emotie"] },
  { id: "sound", nl: "Muziek en geluid", en: "Music and sound", notes: ["Muziek", "Geluidseffecten", "Geluid"] },
  { id: "brand", nl: "Merk en afsluiting", en: "Brand and ending", notes: ["Logo", "Eindkaart", "Studio-vermelding"] },
  { id: "advanced", nl: "Geavanceerd", en: "Advanced", notes: ["Formaat"] },
];

const ROLES: { id: string; role: StudioAssetRole; nl: string; en: string }[] = [
  { id: "primary", role: "PRIMARY_CHARACTER", nl: "Personage", en: "Character" },
  { id: "second", role: "SECONDARY_CHARACTER", nl: "Extra personage", en: "Another character" },
  { id: "place", role: "ENVIRONMENT_REFERENCE", nl: "Locatie", en: "Location" },
  { id: "product", role: "PRODUCT_REFERENCE", nl: "Product", en: "Product" },
  { id: "clothing", role: "CLOTHING_REFERENCE", nl: "Kleding", en: "Clothing" },
  { id: "brand", role: "BRAND_REFERENCE", nl: "Merk", en: "Brand" },
  { id: "audio", role: "MUSIC_REFERENCE", nl: "Audio", en: "Audio" },
  { id: "start", role: "START_FRAME", nl: "Startbeeld", en: "Start frame" },
  { id: "middle", role: "INTERMEDIATE_FRAME", nl: "Tussenbeeld", en: "Middle frame" },
  { id: "end", role: "END_FRAME", nl: "Eindbeeld", en: "End frame" },
];

function readPrompt() {
  return window.sessionStorage.getItem(homePromptStorageKey(ensureProductionSessionId())) ?? "";
}

function readConceptId(): string | null {
  const fromUrl = new URLSearchParams(window.location.search).get("concept");
  if (filmConcept(fromUrl)) return fromUrl;
  const stored = window.sessionStorage.getItem(STUDIO_FILM_CONCEPT_KEY);
  return filmConcept(stored) ? stored : null;
}

let pendingRaw: string | null = null;
let pendingCache: LibraryItem | null = null;

function readPending(): LibraryItem | null {
  const raw = window.sessionStorage.getItem("hc-studio-pending-item");
  if (raw === pendingRaw) return pendingCache;
  pendingRaw = raw;
  if (!raw) {
    pendingCache = null;
    return pendingCache;
  }
  try {
    pendingCache = JSON.parse(raw) as LibraryItem;
  } catch {
    pendingCache = null;
  }
  return pendingCache;
}

function clearPending() {
  window.sessionStorage.removeItem("hc-studio-pending-item");
  window.dispatchEvent(new Event("hc-studio-pending-item"));
}

let selectionRaw: string | null = null;
let selectionCache: Selection | null = null;

function readStoredSelection(): Selection | null {
  const raw = window.sessionStorage.getItem(STUDIO_SELECTION_KEY);
  if (raw === selectionRaw) return selectionCache;
  selectionRaw = raw;
  if (!raw) {
    selectionCache = null;
    return selectionCache;
  }
  try {
    selectionCache = JSON.parse(raw) as Selection;
  } catch {
    selectionCache = null;
  }
  return selectionCache;
}

function subscribeSelection(onStoreChange: () => void) {
  window.addEventListener("hc-studio-selection", onStoreChange);
  return () => window.removeEventListener("hc-studio-selection", onStoreChange);
}

function subscribeRegenFreedom(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("studio-regen-freedom", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("studio-regen-freedom", onStoreChange);
  };
}

function readRegenFreedom(): RegenFreedomMode {
  const stored = window.localStorage.getItem("studio-regen-freedom");
  if (stored === "smart_repair" || stored === "auto_repair" || stored === "extended_qc" || stored === "review_myself") return stored;
  return "review_myself";
}

function writeRegenFreedom(mode: RegenFreedomMode) {
  window.localStorage.setItem("studio-regen-freedom", mode);
  window.dispatchEvent(new Event("studio-regen-freedom"));
}

const COMMERCIAL_SETTINGS_KEY = "studio-commercial-settings";

function readCommercialSettings(ownerEmail: string | null): CommercialProfile {
  const fallback = commercialProfileForOwner(ownerEmail);
  try {
    const raw = window.localStorage.getItem(COMMERCIAL_SETTINGS_KEY);
    if (!raw) return fallback;
    const stored = JSON.parse(raw) as Partial<CommercialProfile>;
    if (fallback.profile === "homecheff-series") {
      return {
        ...HOMECHEFF_SERIES_COMMERCIAL_PROFILE,
        productPromotion: stored.productPromotion ?? true,
        marketplacePromotion: stored.marketplacePromotion ?? true,
        studioPromotion: stored.studioPromotion ?? true,
        commercialText: stored.commercialText ?? null,
        productUrl: stored.productUrl ?? null,
      };
    }
    return customerCommercialProfile({
      commercialVoiceId: stored.commercialVoiceId,
      narratorVoiceId: stored.narratorVoiceId,
      productPromotion: stored.productPromotion,
      marketplacePromotion: stored.marketplacePromotion,
      studioPromotion: stored.studioPromotion,
      maxCommercialSeconds: stored.maxCommercialSeconds,
      commercialText: stored.commercialText,
      productUrl: stored.productUrl,
    });
  } catch {
    return fallback;
  }
}

function writeCommercialSettings(profile: CommercialProfile) {
  window.localStorage.setItem(COMMERCIAL_SETTINGS_KEY, JSON.stringify(profile));
}

function publishSelection() {
  window.dispatchEvent(new Event("hc-studio-selection"));
}

function resetStudioHomeChat() {
  const sessionId = startFreshProductionSession();
  window.sessionStorage.removeItem(STUDIO_SELECTION_KEY);
  window.sessionStorage.removeItem(STUDIO_FILM_CONCEPT_KEY);
  window.sessionStorage.removeItem(STUDIO_FEED_SCROLL_KEY);
  publishSelection();
  for (const event of ["hc-studio-home-picks", "hc-studio-home-prompt", "hc-studio-pending-item"]) {
    window.dispatchEvent(new Event(event));
  }
  return sessionId;
}

const EMPTY_PICKS: LibraryPick[] = [];
let picksRaw = "";
let picksCache: LibraryPick[] = EMPTY_PICKS;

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

export default function StudioHomePage() {
  const router = useRouter();
  const [locale] = useLocale();
  const en = locale === "en";
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [roleMenu, setRoleMenu] = useState(false);
  const [picking, setPicking] = useState<(typeof ROLES)[number] | null>(null);
  const [roleNote, setRoleNote] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingCapability, setPendingCapability] = useState<{ capabilityId: string; message: string; hc: number | null; projectId?: string | null; sourceVersion?: number;
    montage?: { assetIds: string[]; audioAssetId: string | null } } | null>(null);
  const [chatPreviewUrl, setChatPreviewUrl] = useState("");
  const [montageJob, setMontageJob] = useState<LocalMontageJobStatus | null>(null);
  const [montageProjectId, setMontageProjectId] = useState<string | null>(null);
  const [montageRefresh, setMontageRefresh] = useState(0);
  const [directorChoices, setDirectorChoices] = useState<string[]>([]);
  const tiktokAllowed = useTikTokInternalAccess();
  const [tiktokChatTracks, setTiktokChatTracks] = useState<Array<{
    commercialMusicId: string;
    title: string;
    artist: string;
    rankPosition: number;
    previewUrl: string | null;
    trendingSongClip: { songClipId: string; previewUrl: string | null; duration: number | null } | null;
    fullDurationSongClip: { songClipId: string; previewUrl: string | null; duration: number | null } | null;
  }>>([]);
  const [tiktokChatPlaying, setTiktokChatPlaying] = useState<string | null>(null);
  const [selectedMusic, setSelectedMusic] = useState<SelectedMusic | null>(null);
  const [trendNote, setTrendNote] = useState("");
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const regenMode = useSyncExternalStore(subscribeRegenFreedom, readRegenFreedom, () => "review_myself" as RegenFreedomMode);
  const [ownerEmail, setOwnerEmail] = useState<string | null>(null);
  const [commercialSettings, setCommercialSettings] = useState<CommercialProfile>(customerCommercialProfile({}));
  const selection = useSyncExternalStore(subscribeSelection, readStoredSelection, () => null);
  const selectionKey = selection ? `${selection.id}:${selection.versionId ?? ""}` : "none";
  const [draftKeySeen, setDraftKeySeen] = useState("none");
  const [draft, setDraft] = useState<CustomerDraft>(emptyDraft());
  const draftRef = useRef(draft);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const freshHomeSession = useRef<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const voiceRef = useRef<HTMLAudioElement>(null);
  const musicRef = useRef<HTMLAudioElement>(null);
  const effectRef = useRef<HTMLAudioElement>(null);
  const [playhead, setPlayhead] = useState(0);
  const [videoDuration, setVideoDuration] = useState(4);

  useEffect(() => {
    if (voiceRef.current) voiceRef.current.volume = draft.voiceVolume;
    if (musicRef.current) musicRef.current.volume = draft.musicVolume;
  }, [draft.voiceVolume, draft.musicVolume]);
  useEffect(() => {
    void fetch("/api/me/account", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as { email?: string };
        const email = body.email ?? null;
        setOwnerEmail(email);
        setCommercialSettings(readCommercialSettings(email));
      })
      .catch(() => undefined);
  }, []);

  function alignStems(action: "play" | "pause" | "seek") {
    const video = videoRef.current;
    if (!video || !selection?.stems) return;
    for (const audio of [voiceRef.current, musicRef.current, effectRef.current]) {
      if (!audio) continue;
      if (audio === voiceRef.current) audio.volume = draft.voiceVolume;
      else if (audio === musicRef.current) audio.volume = draft.musicVolume;
      if (action === "seek" || Math.abs(audio.currentTime - video.currentTime) > 0.12) audio.currentTime = video.currentTime;
      if (action === "pause" || video.paused) audio.pause();
      else void audio.play().catch(() => undefined);
    }
  }
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);
  useEffect(() => {
    let active = true;
    const openingSession = ensureProductionSessionId();
    const resumesPublicChat = `${window.location.pathname}${window.location.search}` === STUDIO_PUBLIC_CHAT_RETURN_TO;
    const owner = fetchAuthSessionJson().then(({ user }) => user?.isActive ? user.id : null);
    void owner
      .then((ownerId) => {
        if (!active) return;
        bindStudioOwnerId(ownerId);
        if (!ownerId) return;
        if (resumesPublicChat) {
          const handoff = takePublicChatDraft(window.sessionStorage);
          if (handoff) {
            const { prompt, locale } = handoff;
            if (locale) setActiveLocale(locale, { persist: true });
            const session = startFreshProductionSession();
            window.sessionStorage.setItem(homePromptStorageKey(session), prompt);
            window.sessionStorage.setItem(customerThreadStorageKey(null, session), JSON.stringify([{ id: "public-chat", text: prompt }]));
            // Resume as an editable new idea, never as an instruction to an open production.
            window.sessionStorage.removeItem(STUDIO_SELECTION_KEY);
            window.sessionStorage.removeItem(STUDIO_HOME_PICKS_KEY);
            window.sessionStorage.removeItem("hc-studio-pending-item");
            window.sessionStorage.removeItem(STUDIO_FILM_CONCEPT_KEY);
            publishSelection();
            window.dispatchEvent(new Event("hc-studio-home-picks"));
            window.dispatchEvent(new Event("hc-studio-pending-item"));
            window.dispatchEvent(new Event("hc-studio-home-prompt"));
            router.replace(STUDIO_PUBLIC_CHAT_PROPOSAL);
            return;
          }
        }
        if (ensureProductionSessionId() !== openingSession) return;
        const params = new URLSearchParams(window.location.search);
        const projectId = params.get("edit") || params.get("projectId") || readActiveChatDraft<{ projectId?: string | null }>()?.projectId;
        if (projectId) setMontageProjectId((current) => current ?? projectId);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [router]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("newChat") === "1") {
      freshHomeSession.current = resetStudioHomeChat();
      queueMicrotask(() => composerRef.current?.focus());
      router.replace("/studio/app", { scroll: false });
    }
    window.sessionStorage.removeItem(STUDIO_HOME_PROMPT_KEY);
    window.sessionStorage.removeItem("hc-chat-production-draft");
    window.localStorage.removeItem("hc-chat-production-draft");
    window.sessionStorage.removeItem("hc-studio-draft:new:latest");
    window.sessionStorage.removeItem("hc-studio-draft-history:new:latest");
    window.sessionStorage.removeItem("hc-studio-customer-thread:new");
  }, [router]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("newChat") === "1") return;
    const musicSession = ensureProductionSessionId();
    const presetId = params.get("preset");
    if (presetId) {
      const card = studioPresetCards().find((item) => item.id === presetId);
      if (card) {
        queueMicrotask(() => setNotice(en
          ? `Preset ${card.title} is ready. Upload the requested files here. Paid production still needs a cost confirmation.`
          : `Preset ${card.title} staat klaar. Upload hier de gevraagde bestanden. Betaalde productie vraagt eerst een kostenbevestiging.`));
      }
    }
    const person = params.get("personage");
    if (person && params.get("act") === "aanpassen") {
      queueMicrotask(() => setNotice(en ? `You are changing ${person}. The others stay as they are.` : `Je past ${person} aan. De anderen blijven zoals ze zijn.`));
    }
    const remembered = readRememberedMusic();
    if (remembered) queueMicrotask(() => setSelectedMusic(remembered));
    const conceptId = params.get("concept");
    if (conceptId) {
      void fetch(`/api/studio/music-concept?projectId=${encodeURIComponent(conceptId)}`, { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) return;
          const body = (await response.json()) as { project?: { studioHandoffJson?: { music?: SelectedMusic } } };
          if (ensureProductionSessionId() === musicSession && body.project?.studioHandoffJson?.music) {
            rememberSelectedMusic(body.project.studioHandoffJson.music);
            setSelectedMusic(body.project.studioHandoffJson.music);
          }
        })
        .catch(() => undefined);
    } else if (tiktokAllowed && freshHomeSession.current !== musicSession) {
      void fetch("/api/studio/tiktok/choice?projectId=default", { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) return;
          const body = (await response.json()) as { choice?: { title?: string; artist?: string; previewUrl?: string | null; songClipId?: string; commercialMusicId?: string; thumbnailUrl?: string | null; durationSeconds?: number | null; clipDurationSeconds?: number | null; rankPosition?: number | null; countryCode?: string | null; genre?: string | null; dateRange?: string | null; clipKind?: "trending" | "full" } | null };
          if (ensureProductionSessionId() !== musicSession || !body.choice?.title) return;
          const music = selectedMusicFromTikTok({
            title: body.choice.title,
            artist: body.choice.artist || "",
            previewUrl: body.choice.previewUrl,
            songClipId: body.choice.songClipId,
            commercialMusicId: body.choice.commercialMusicId,
            thumbnailUrl: body.choice.thumbnailUrl,
            durationSeconds: body.choice.durationSeconds,
            clipDurationSeconds: body.choice.clipDurationSeconds,
            rankPosition: body.choice.rankPosition,
            countryCode: body.choice.countryCode,
            genre: body.choice.genre,
            dateRange: body.choice.dateRange,
            clipKind: body.choice.clipKind ?? null,
          });
          rememberSelectedMusic(music);
          setSelectedMusic(music);
        })
        .catch(() => undefined);
    }
  }, [en, tiktokAllowed]);
  if (draftKeySeen !== selectionKey) {
    setDraftKeySeen(selectionKey);
    setDraft(selection
      ? parseDraft(window.sessionStorage.getItem(draftKey(selection.id, selection.versionId)), selection.id, selection.versionId, selection.versionNumber)
      : parseDraft(window.sessionStorage.getItem(draftKey(null, null, ensureProductionSessionId())), null, null, null));
  }
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const [shown, setShown] = useState(6);
  const [marketplaceOpen, setMarketplaceOpen] = useState(false);
  const [marketplaceItems, setMarketplaceItems] = useState<MarketplaceItem[] | null>(null);
  const [marketplaceNote, setMarketplaceNote] = useState("");
  const pending = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("hc-studio-pending-item", onStoreChange);
      return () => window.removeEventListener("hc-studio-pending-item", onStoreChange);
    },
    readPending,
    () => null,
  );
  const prompt = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("hc-studio-home-prompt", onStoreChange);
      return () => window.removeEventListener("hc-studio-home-prompt", onStoreChange);
    },
    readPrompt,
    () => "",
  );
  const picks = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("hc-studio-home-picks", onStoreChange);
      return () => window.removeEventListener("hc-studio-home-picks", onStoreChange);
    },
    readPicks,
    () => EMPTY_PICKS,
  );

  const conceptId = useSyncExternalStore(
    () => () => undefined,
    readConceptId,
    () => null,
  );

  useEffect(() => {
    const openingSession = ensureProductionSessionId();
    void fetch("/api/studio/creative-production", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          setProjects([]);
          return;
        }
        const body = (await response.json()) as { projects?: Project[] };
        const list = body.projects ?? [];
        setProjects(list);
        if (ensureProductionSessionId() !== openingSession) return;
        const edit = new URLSearchParams(window.location.search).get("edit");
        const project = edit ? list.find((item) => item.id === edit) : undefined;
        if (!project) return;
        const versionId = project.versionId ?? null;
        const versionNumber = project.versionNumber ?? null;
        const next = parseDraft(window.sessionStorage.getItem(draftKey(project.id, versionId)), project.id, versionId, versionNumber);
        const seeded = {
          ...next,
          spoken: next.spoken || project.spoken || "",
          subtitle: next.subtitle || project.subtitle || "",
          website: next.website || project.website || "",
          musicVolume: next.appliedPrompt ? next.musicVolume : (project.musicVolume ?? next.musicVolume),
          textSize: next.appliedPrompt ? next.textSize : (project.textSize ?? next.textSize),
          textX: next.appliedPrompt ? next.textX : (project.textX ?? next.textX),
          textY: next.appliedPrompt ? next.textY : (project.textY ?? next.textY),
          baselineSpoken: project.recordedSpoken || next.baselineSpoken || project.spoken || "",
          baselineSubtitle: next.baselineSubtitle || project.subtitle || "",
        };
        window.sessionStorage.setItem(draftKey(project.id, versionId), JSON.stringify(seeded));
        setDraft(seeded);
        window.sessionStorage.setItem(STUDIO_SELECTION_KEY, JSON.stringify({
          id: project.id,
          title: project.title || "Project",
          versionId,
          versionNumber,
          previewUrl: project.previewUrl ?? null,
          previewKind: project.previewKind ?? null,
          videoUrl: project.videoUrl ?? (project.previewKind === "video" ? project.previewUrl ?? null : null),
          cleanUrl: project.versions?.find((version) => version.id === versionId)?.cleanUrl ?? project.versions?.[0]?.cleanUrl ?? null,
          separateAudio: project.separateAudio === true,
          bakedText: project.bakedText === true,
          stems: project.stems ?? null,
        }));
        publishSelection();
      })
      .catch(() => setProjects([]));
  }, []);

  useEffect(() => {
    const saved = Number(window.sessionStorage.getItem(STUDIO_FEED_SCROLL_KEY) ?? "0");
    if (saved > 0) window.scrollTo(0, saved);
    const onScroll = () => window.sessionStorage.setItem(STUDIO_FEED_SCROLL_KEY, String(window.scrollY));
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [projects]);

  function historyKey(projectId: string | null, versionId: string | null) {
    return `hc-studio-draft-history:${projectId ?? `session:${ensureProductionSessionId()}`}:${versionId ?? "latest"}`;
  }

  function rememberDraft(next: CustomerDraft, options?: { history?: boolean }) {
    const current = draftRef.current;
    if (options?.history !== false && JSON.stringify({ ...next, prompt: "" }) !== JSON.stringify({ ...current, prompt: "" })) {
      const key = historyKey(current.projectId, current.versionId);
      const stack = JSON.parse(window.sessionStorage.getItem(key) ?? "[]") as CustomerDraft[];
      stack.push(current);
      window.sessionStorage.setItem(key, JSON.stringify(stack.slice(-20)));
      window.sessionStorage.removeItem(`${key}:redo`);
    }
    window.sessionStorage.setItem(draftKey(next.projectId, next.versionId), JSON.stringify(next));
    draftRef.current = next;
    setDraft(next);
  }

  function undoDraft(): boolean {
    const current = draftRef.current;
    const key = historyKey(current.projectId, current.versionId);
    const stack = JSON.parse(window.sessionStorage.getItem(key) ?? "[]") as CustomerDraft[];
    const undone = undoProductionDraft(stack, current);
    if (!undone) return false;
    const redo = JSON.parse(window.sessionStorage.getItem(`${key}:redo`) ?? "[]") as CustomerDraft[];
    window.sessionStorage.setItem(key, JSON.stringify(undone.stack));
    window.sessionStorage.setItem(`${key}:redo`, JSON.stringify([...redo, ...undone.redo].slice(-20)));
    window.sessionStorage.setItem(draftKey(undone.current.projectId, undone.current.versionId), JSON.stringify(undone.current));
    draftRef.current = undone.current;
    setDraft(undone.current);
    return true;
  }

  function redoDraft() {
    const current = draftRef.current;
    const key = historyKey(current.projectId, current.versionId);
    const redo = JSON.parse(window.sessionStorage.getItem(`${key}:redo`) ?? "[]") as CustomerDraft[];
    const next = redo.pop();
    if (!next) return;
    const stack = JSON.parse(window.sessionStorage.getItem(key) ?? "[]") as CustomerDraft[];
    stack.push(current);
    window.sessionStorage.setItem(key, JSON.stringify(stack.slice(-20)));
    window.sessionStorage.setItem(`${key}:redo`, JSON.stringify(redo));
    window.sessionStorage.setItem(draftKey(next.projectId, next.versionId), JSON.stringify(next));
    draftRef.current = next;
    setDraft(next);
  }

  function draftFor(project: Project, versionId: string | null, versionNumber: number | null) {
    const next = parseDraft(window.sessionStorage.getItem(draftKey(project.id, versionId)), project.id, versionId, versionNumber);
    return {
      ...next,
      spoken: next.spoken || project.spoken || "",
      subtitle: next.subtitle || project.subtitle || "",
      website: next.website || project.website || "",
      musicVolume: next.appliedPrompt ? next.musicVolume : (project.musicVolume ?? next.musicVolume),
      textSize: next.appliedPrompt ? next.textSize : (project.textSize ?? next.textSize),
      textX: next.appliedPrompt ? next.textX : (project.textX ?? next.textX),
      textY: next.appliedPrompt ? next.textY : (project.textY ?? next.textY),
      baselineSpoken: project.recordedSpoken || next.baselineSpoken || project.spoken || "",
      baselineSubtitle: next.baselineSubtitle || project.subtitle || "",
    };
  }

  function chooseProject(project: Project) {
    rememberDraft(draft);
    const versionId = project.versionId ?? null;
    const versionNumber = project.versionNumber ?? null;
    const next = draftFor(project, versionId, versionNumber);
    window.sessionStorage.setItem(draftKey(project.id, versionId), JSON.stringify(next));
    const selected: Selection = {
      id: project.id,
      title: project.title || "Project",
      versionId,
      versionNumber,
      previewUrl: project.previewUrl ?? null,
      previewKind: project.previewKind ?? null,
      videoUrl: project.videoUrl ?? (project.previewKind === "video" ? project.previewUrl ?? null : null),
      cleanUrl: project.versions?.find((version) => version.number === versionNumber)?.cleanUrl ?? null,
      separateAudio: project.separateAudio === true,
      bakedText: project.bakedText === true,
      stems: project.stems ?? null,
    };
    window.sessionStorage.setItem(STUDIO_SELECTION_KEY, JSON.stringify(selected));
    publishSelection();
    setPausedAt(null);
    setNotice("");
    document.getElementById("studio-chat")?.scrollIntoView({ block: "start" });
  }

  function startSequel(project: Project) {
    const series = project.series;
    if (!series?.characters?.length) {
      setNotice(en ? "This video has no saved series yet." : "Bij deze video is nog geen serie bewaard.");
      return;
    }
    const memory = parseCustomerMemory(window.sessionStorage.getItem(STUDIO_CUSTOMER_MEMORY_KEY));
    window.sessionStorage.setItem(STUDIO_CUSTOMER_MEMORY_KEY, JSON.stringify({ ...memory, series }));
    chooseProject(project);
    setNotice(en
      ? `Sequel to ${series.title || project.title}. ${series.characters.join(", ")} stay. Say what happens this time.`
      : `Vervolg op ${series.title || project.title}. ${series.characters.join(", ")} blijven. Zeg wat er deze keer gebeurt.`);
    document.getElementById("studio-chat")?.scrollIntoView({ block: "start" });
  }

  function startTemplate(project: Project) {
    const memory = parseCustomerMemory(window.sessionStorage.getItem(STUDIO_CUSTOMER_MEMORY_KEY));
    window.sessionStorage.setItem(STUDIO_CUSTOMER_MEMORY_KEY, JSON.stringify({ ...memory, templateTitle: project.title }));
    chooseProject(project);
    setNotice(en
      ? `${project.title || "This video"} stays as it is and becomes the basis. Say what should change.`
      : `${project.title || "Deze video"} blijft intact en wordt de basis. Zeg wat er deze keer anders is.`);
    document.getElementById("studio-chat")?.scrollIntoView({ block: "start" });
  }

  function askAbout(project: Project, sentence: string) {
    chooseProject(project);
    const versionId = project.versionId ?? null;
    const versionNumber = project.versionNumber ?? null;
    const next = parseDraft(window.sessionStorage.getItem(draftKey(project.id, versionId)), project.id, versionId, versionNumber);
    rememberDraft({ ...next, prompt: sentence });
  }

  function clearSelection() {
    rememberDraft(draft);
    window.sessionStorage.removeItem(STUDIO_SELECTION_KEY);
    publishSelection();
    setPausedAt(null);
  }

  function setPrompt(value: string) {
    window.sessionStorage.setItem(homePromptStorageKey(ensureProductionSessionId()), value);
    window.dispatchEvent(new Event("hc-studio-home-prompt"));
  }

  function addFiles(files: File[]) {
    const sessionId = ensureProductionSessionId();
    const key = studioChatSessionKey("hc-studio-chat-media", selection?.id);
    for (const file of files) void (async () => {
      const support = fileSupport(file.name);
      const text = support.readable ? await file.text() : null;
      if (ensureProductionSessionId() !== sessionId) return;
      const item = { ...attachmentFromName(file.name, chatText, text), id: crypto.randomUUID(), progress: support.upload === "library" ? 0 : undefined };
      setAttachments((current) => [...current, item]);
      if (support.upload !== "library") return;
      try {
        const asset = await uploadStudioLibraryMedia(file, (progress) => {
          setAttachments((current) => current.map((row) => row.id === item.id ? { ...row, progress: Math.min(99, progress) } : row));
        }, en);
        const kind = chatMediaKind(asset.mimeType ?? file.type, file.name);
        const media = readChatMedia(window.sessionStorage, key);
        if (!media.some((row) => row.assetId === asset.id)) writeChatMedia(window.sessionStorage, key, [...media, {
          assetId: asset.id, kind, fileName: asset.title || file.name, role: kind === "video" ? "edit" : item.role === "product" ? "product" : undefined,
          mimeType: asset.mimeType ?? file.type, previewUrl: asset.previewUrl ?? null, durationSeconds: asset.durationSeconds ?? null,
          progress: 100, state: "ready",
        }]);
        setAttachments((current) => current.map((row) => row.id === item.id ? { ...row, libraryId: asset.id, progress: 100 } : row));
      } catch (error) {
        setAttachments((current) => current.map((row) => row.id === item.id ? {
          ...row, support: "refused", progress: undefined, error: error instanceof Error ? error.message : (en ? "Upload failed." : "Upload mislukt."),
        } : row));
      }
    })();
  }

  function startNewChat() {
    freshHomeSession.current = resetStudioHomeChat();
    const next = emptyDraft();
    draftRef.current = next;
    setDraft(next);
    setSelectedMusic(null);
    setAttachments([]);
    setNotice("");
    setPendingCapability(null);
    setChatPreviewUrl("");
    setMontageJob(null);
    setMontageProjectId(null);
    setPausedAt(null);
    setPlayhead(0);
    setDirectorChoices([]);
    setTiktokChatTracks([]);
    setTiktokChatPlaying(null);
    setTrendNote("");
    setPicking(null);
    setRoleMenu(false);
    setRoleNote("");
    composerRef.current?.focus();
    if (window.location.search || window.location.hash) router.replace("/studio/app", { scroll: false });
  }

  const chatText = selection ? draft.prompt : prompt;
  const productBrief = !selection && productCommercialRequest([chatText], [
    ...picks.map(pick => pick.item), ...attachments.filter(file => file.role === "product").map(() => ({ kind: "image" })),
  ]);
  const manualFields = NOTE_FIELDS.filter((field) => selection || field.when === "always");

  return (
    <main className={selection?.videoUrl ? "s2-home s2-split" : "s2-home"}>
      <div className="s2-desk" id="studio-chat">
      <div className="s2-lib-head">
        <h1>{selection ? (en ? "What do you want to change?" : "Wat wil je aanpassen?") : (en ? "What do you want to make?" : "Wat wil je maken?")}</h1>
        <button type="button" className="s2-quiet" onClick={startNewChat}>{en ? "New chat" : "Nieuwe chat"}</button>
      </div>
      <p className="s2-lead s2-muted">
        {en
          ? "Describe your idea. A chat message never starts a paid production."
          : "Beschrijf je idee. Een chatbericht start nooit een betaalde productie."}
      </p>
      {selection ? (
      <details className="s2-advanced">
        <summary>{en ? "Advanced settings" : "Geavanceerde instellingen"}</summary>
      <fieldset className="s2-muted" style={{ border: 0, padding: 0, margin: "12px 0 16px" }}>
        <legend>{en ? "Automatic quality repair" : "Automatisch kwaliteitsherstel"}</legend>
        {([
          ["review_myself", en ? "I check myself" : "Zelf controleren"],
          ["smart_repair", en ? "Check automatically" : "Automatisch controleren"],
          ["auto_repair", en ? "Repair within budget" : "Automatisch herstellen"],
          ["extended_qc", en ? "Extended production direction" : "Uitgebreide productieregie"],
        ] as Array<[RegenFreedomMode, string]>).map(([mode, label]) => (
          <label key={mode} style={{ display: "block", marginTop: 6 }}>
            <input
              type="radio"
              name="regen-freedom"
              checked={regenMode === mode}
              onChange={() => {
                writeRegenFreedom(mode);
              }}
            />{" "}
            {label}
          </label>
        ))}
        <p>
          {en
            ? `Confirmed maximum stays in force. Current choice: ${resolveRegenFreedom({ mode: regenMode }).maxAttemptsPerScene} paid attempts per scene.`
            : `Het bevestigde maximum blijft gelden. Huidige keuze: ${resolveRegenFreedom({ mode: regenMode }).maxAttemptsPerScene} betaalde pogingen per scène.`}
        </p>
      </fieldset>
      {!productBrief ? <fieldset className="s2-muted" style={{ border: 0, padding: 0, margin: "0 0 16px" }}>
        <legend>{en ? "Commercial close" : "Commerciële afsluiting"}</legend>
        <p>
          {en
            ? "A commercial voice-over stays off-screen and never gets automatic lipsync. HomeCheff series use Emma for product, marketplace and Studio lines, with Denzel E for Rasta, and a close of at most 10 seconds. Other customers choose their own voice, branding and commercial. HomeCheff characters are not added to customer films."
            : "Een commerciële voice-over blijft buiten beeld en krijgt nooit automatisch lipsync. De HomeCheff-serie gebruikt Emma voor product, marktplaats en Studio, Denzel E voor Rasta, en een afsluiting van maximaal 10 seconden. Andere klanten kiezen hun eigen stem, huisstijl en commercial. HomeCheff-personages komen niet in klantfilms."}
        </p>
        <label style={{ display: "block", marginTop: 8 }}>
          {en ? "Commercial voice-over" : "Commerciële voice-overstem"}
          <input
            value={commercialSettings.commercialVoiceId ?? ""}
            readOnly={commercialSettings.profile === "homecheff-series"}
            onChange={(event) => {
              const next = customerCommercialProfile({ ...commercialSettings, commercialVoiceId: event.target.value });
              setCommercialSettings(next);
              writeCommercialSettings(next);
            }}
            placeholder={commercialSettings.profile === "homecheff-series" ? "Emma" : (en ? "Your own voice id" : "Eigen stem-id")}
            style={{ display: "block", width: "100%", marginTop: 4 }}
          />
        </label>
        <label style={{ display: "block", marginTop: 8 }}>
          {en ? "Narrator voice" : "Vertelstem"}
          <input
            value={commercialSettings.narratorVoiceId ?? ""}
            onChange={(event) => {
              const next = commercialSettings.profile === "homecheff-series"
                ? { ...commercialSettings, narratorVoiceId: event.target.value || null }
                : customerCommercialProfile({ ...commercialSettings, narratorVoiceId: event.target.value });
              setCommercialSettings(next);
              writeCommercialSettings(next);
            }}
            style={{ display: "block", width: "100%", marginTop: 4 }}
          />
        </label>
        {([
          ["productPromotion", en ? "Product promotion" : "Productpromotie"],
          ["marketplacePromotion", en ? "Marketplace promotion" : "Marktplaatspromotie"],
          ["studioPromotion", en ? "Studio promotion" : "Studio-promotie"],
        ] as Array<["productPromotion" | "marketplacePromotion" | "studioPromotion", string]>).map(([key, label]) => (
          <label key={key} style={{ display: "block", marginTop: 6 }}>
            <input
              type="checkbox"
              checked={commercialSettings[key]}
              onChange={(event) => {
                const next = { ...commercialSettings, [key]: event.target.checked };
                setCommercialSettings(next);
                writeCommercialSettings(next);
              }}
            />{" "}
            {label}
          </label>
        ))}
        <label style={{ display: "block", marginTop: 8 }}>
          {en ? "Maximum commercial seconds" : "Maximale reclameduur"}
          <input
            type="number"
            min={0}
            max={commercialSettings.profile === "homecheff-series" ? 10 : 30}
            value={commercialSettings.maxCommercialSeconds}
            readOnly={commercialSettings.profile === "homecheff-series"}
            onChange={(event) => {
              const next = customerCommercialProfile({ ...commercialSettings, maxCommercialSeconds: Number(event.target.value) });
              setCommercialSettings(next);
              writeCommercialSettings(next);
            }}
            style={{ display: "block", width: "100%", marginTop: 4 }}
          />
        </label>
        <label style={{ display: "block", marginTop: 8 }}>
          {en ? "Own commercial text" : "Eigen commerciële tekst"}
          <input
            value={commercialSettings.commercialText ?? ""}
            onChange={(event) => {
              const next = { ...commercialSettings, commercialText: event.target.value || null };
              setCommercialSettings(next);
              writeCommercialSettings(next);
            }}
            style={{ display: "block", width: "100%", marginTop: 4 }}
          />
        </label>
        <label style={{ display: "block", marginTop: 8 }}>
          {en ? "Product link" : "Productlink"}
          <input
            value={commercialSettings.productUrl ?? ""}
            onChange={(event) => {
              const next = { ...commercialSettings, productUrl: event.target.value || null };
              setCommercialSettings(next);
              writeCommercialSettings(next);
            }}
            style={{ display: "block", width: "100%", marginTop: 4 }}
          />
        </label>
        <p>
          {en
            ? `End card, logo and house style: ${commercialSettings.customEndCard ? "your own" : "HomeCheff series"}. Signed in as ${ownerEmail ?? "guest"}.`
            : `Eindkaart, logo en huisstijl: ${commercialSettings.customEndCard ? "eigen keuze" : "HomeCheff-serie"}. Ingelogd als ${ownerEmail ?? "gast"}.`}
        </p>
      </fieldset> : null}
      </details>
      ) : null}
      {selectedMusic && !selection ? <p>{musicCardPrompt(selectedMusic, en ? "en" : "nl")}</p> : null}
      {selectedMusic ? (
        <StudioMusicCard
          music={selectedMusic}
          en={en}
          onChange={() => router.push("/studio/app/tiktok/music")}
          onRemove={() => {
            rememberSelectedMusic(null);
            setSelectedMusic(null);
            void fetch("/api/studio/tiktok/choice", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ projectId: "default", choice: null }),
            });
          }}
        />
      ) : null}
      {selectedMusic && !selection ? (
        <div className="s2-tiles">
          {(en
            ? ["Make something funny", "Promote my product", "Use my characters", "Make an ad", "Make a music video", "Follow your creativity"]
            : ["Bedenk iets grappigs", "Promoot mijn product", "Gebruik mijn personages", "Maak een reclamevideo", "Maak een muziekvideo", "Laat je creativiteit de vrije loop"]
          ).map((label) => (
            <button key={label} type="button" className="s2-tile" onClick={() => setPrompt(label)}>{label}</button>
          ))}
        </div>
      ) : null}
      {filmConcept(conceptId) ? (
        <p>{en ? filmConcept(conceptId)?.questionEn : filmConcept(conceptId)?.questionNl}</p>
      ) : null}
      {selection ? (
        <div className="s2-chip">
          <span className="s2-thumb s2-thumb-sm" aria-hidden="true">{(projects?.find((item) => item.id === selection.id)?.posterUrl || (selection.previewKind === "image" && selection.previewUrl)) ? <span style={{ background: `center / cover no-repeat url(${JSON.stringify(projects?.find((item) => item.id === selection.id)?.posterUrl || selection.previewUrl)})` }} /> : null}</span>
          <strong>{selection.title}</strong>
          <span>{selection.versionNumber != null ? `v${selection.versionNumber}` : (en ? "latest" : "nieuwste")}</span>
          <button type="button" className="s2-quiet" aria-label={en ? "Remove selected video" : "Geselecteerde video verwijderen"} onClick={clearSelection}>×</button>
        </div>
      ) : null}
      <form
        className="s2-field s2-composer"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          addFiles([...event.dataTransfer.files]);
        }}
        onSubmit={(event) => {
          event.preventDefault();
          const text = chatText.trim();
          if (!text) return;
          const wantsTikTokMusic = tiktokAllowed && (
            /\btik[\s-]?tok\b|\btrending\b|\bviraal\b|\bviral\b/i.test(text) ||
            (tiktokChatTracks.length > 0 && /^(?:beluister|preview|vorige muziek|eerste|tweede|derde|nummer\s+[123])\b/i.test(text))
          );
          if (!selection && !selectedMusic && !wantsTikTokMusic) {
            const key = customerThreadStorageKey(null, ensureProductionSessionId());
            const entries = parseCustomerThread(window.sessionStorage.getItem(key));
            if (!window.sessionStorage.getItem(homePromptStorageKey(ensureProductionSessionId()))?.trim()) return;
            window.sessionStorage.setItem(key, JSON.stringify(appendCustomerThread(entries, { id: crypto.randomUUID(), text })));
            setPrompt("");
            window.dispatchEvent(new Event("hc-studio-customer-thread"));
            router.push(studioPresetProposalHref());
            return;
          }
          if (selection?.versionNumber && /(?:laatste .*beeld|eindbeeld|stilzetten|stil\s*staan|\bmontage\b|\binkorten\b)/i.test(text)) {
            const key = crypto.randomUUID();
            window.sessionStorage.setItem("studio-edit-"+key, JSON.stringify({id:selection.id,version:selection.versionNumber,text}));
            router.push(studioEditorUrl(selection.id,selection.versionNumber)+"?director="+key);
            return;
          }
          const active = selection && draft.prompt !== draft.appliedPrompt
            ? { ...applySharedEdit(draft, draft.prompt), appliedPrompt: draft.prompt }
            : draft;
          const base = selection ? active : { ...draft, prompt };
          const threadKey = customerThreadStorageKey(selection?.id ?? null);
          const earlierEntries = parseCustomerThread(window.sessionStorage.getItem(threadKey));
          const earlier = earlierEntries.map((entry) => entry.text);
          const memory = parseCustomerMemory(window.sessionStorage.getItem(STUDIO_CUSTOMER_MEMORY_KEY));
          const local = planCustomerTurn({
            message: chatText,
            pinned: base.pinned,
            earlier,
            memory,
            projects: (projects ?? []).map((item) => ({ id: item.id, title: item.title || "" })),
            selectedTitle: selection?.title ?? null,
            separateAudio: selection?.separateAudio === true,
          });
          const tiktokIntent = wantsTikTokMusic ? readTikTokMusicIntent(chatText) : { matched: false, wantsRestore: false, wantsPreview: false, keepVoiceAndSfx: false, pickIndex: null, style: null, season: null };
          const recovered = local.patches.some((patch) => patch.setting === "scenarioVersion") || local.questions.length > 0 || /productieconcept blijft/.test(local.summary);
          void (async () => {
          const soundProjectId = selection?.id || new URLSearchParams(window.location.search).get("edit");
          if (parseLiveCaptionEdit(chatText) || parseLiveTimelineEdit(chatText)) {
            setMontageProjectId(soundProjectId);
            const turn = await runChatCapabilityTurn({ message: chatText, projectId: soundProjectId });
            if (turn) {
              setNotice(turn.reply);
              setPendingCapability(turn.pending ?? null);
            }
            return;
          }
          if (soundProjectId && (isEventSoundInstruction(chatText) || isMusicVolumeInstruction(chatText) || isStyleInstruction(chatText))) {
            const styleOnly = isStyleInstruction(chatText) && !isEventSoundInstruction(chatText) && !isMusicVolumeInstruction(chatText);
            const edited = await fetch("/api/studio/customer-production", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ projectId: soundProjectId, instruction: chatText }),
            });
            const body = (await edited.json().catch(() => null)) as { ok?: boolean; summary?: string; code?: string } | null;
            setNotice(body?.ok
              ? (body.summary || (styleOnly
                ? (en ? "Only the text layers changed. Picture and motion stay." : "Alleen de tekstlagen zijn veranderd. Beeld en beweging blijven staan.")
                : (en ? "Only the sound layers changed. Picture and motion stay." : "Alleen de geluidslagen zijn veranderd. Beeld en beweging blijven staan.")))
              : (styleOnly
                ? (en ? "The text change did not finish. The picture stays as it is." : "De tekstwijziging is niet afgerond. Het beeld blijft staan.")
                : (en ? "The sound change did not finish. The picture stays as it is." : "De geluidswijziging is niet afgerond. Het beeld blijft staan.")));
            return;
          }
          if (tiktokIntent.matched) {
            try {
              if (tiktokIntent.wantsRestore) {
                await fetch("/api/studio/tiktok/choice", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ projectId: "default", choice: null }),
                });
                setNotice(en ? "The previous music selection is restored. Dialogue and sound effects stay unchanged." : "De vorige muziekselectie is teruggezet. Dialoog en geluidseffecten blijven hetzelfde.");
                return;
              }
              const response = await fetch(`/api/studio/tiktok/trending?q=${encodeURIComponent(chatText)}`, { cache: "no-store" });
              const body = await response.json() as { ok?: boolean; suggestions?: Array<{ commercialMusicId: string; title: string; artist: string; rankPosition: number; reason: string; previewUrl?: string | null; trendingSongClip?: { songClipId: string; previewUrl?: string | null; duration?: number | null } | null; fullDurationSongClip?: { songClipId: string; previewUrl?: string | null; duration?: number | null } | null }>; tracks?: Array<{ commercialMusicId: string; title: string; artist: string; rankPosition: number; previewUrl?: string | null; trendingSongClip?: { songClipId: string; previewUrl?: string | null; duration?: number | null } | null; fullDurationSongClip?: { songClipId: string; previewUrl?: string | null; duration?: number | null } | null }>; errorCode?: string };
              const suggestions = body.suggestions && body.suggestions.length > 0
                ? body.suggestions
                : (tiktokIntent.style || tiktokIntent.season ? [] : (body.tracks ?? []).slice(0, 5));
              if (body.ok && suggestions.length > 0) {
                const picked = tiktokIntent.pickIndex != null ? suggestions[tiktokIntent.pickIndex] : null;
                const preview = (picked ?? suggestions[0])?.trendingSongClip?.previewUrl || (picked ?? suggestions[0])?.previewUrl;
                if (tiktokIntent.wantsPreview && preview) {
                  const audio = new Audio(preview);
                  void audio.play().catch(() => undefined);
                }
                setTiktokChatTracks(suggestions.map((item) => ({
                  commercialMusicId: item.commercialMusicId,
                  title: item.title,
                  artist: item.artist,
                  rankPosition: item.rankPosition,
                  previewUrl: item.previewUrl ?? null,
                  trendingSongClip: item.trendingSongClip ? { songClipId: item.trendingSongClip.songClipId, previewUrl: item.trendingSongClip.previewUrl ?? null, duration: item.trendingSongClip.duration ?? null } : null,
                  fullDurationSongClip: item.fullDurationSongClip ? { songClipId: item.fullDurationSongClip.songClipId, previewUrl: item.fullDurationSongClip.previewUrl ?? null, duration: item.fullDurationSongClip.duration ?? null } : null,
                })));
                const measured = `${en ? "Measured TikTok tracks from the fetched catalog" : "Gemeten TikTok-nummers uit de opgehaalde catalogus"}: ${suggestions.map((item, index) => `${index + 1}. ${item.title} — ${item.artist} (#${item.rankPosition})`).join(" · ")}.`;
                const keep = tiktokIntent.keepVoiceAndSfx ? (en ? " Dialogue and sound effects stay the same." : " Stemmen en geluidseffecten blijven hetzelfde.") : "";
                setNotice(`${measured}${keep} ${en ? "Preview a track and choose it here. Nothing is published from chat." : "Beluister een nummer en kies het hier. Vanuit de chat wordt niets gepubliceerd."}`);
              } else {
                setNotice(tiktokIntent.style || tiktokIntent.season
                  ? (en ? "No matching tracks were found in the fetched TikTok catalog. Nothing was invented." : "In de opgehaalde TikTok-catalogus zijn geen passende nummers gevonden. Er is niets verzonnen.")
                  : (en ? "Current TikTok trend data is unavailable. You can still use the existing music library, uploads, AI music, earlier project music, or mute music." : "Actuele TikTok-trenddata is niet beschikbaar. Je kunt nog steeds de bestaande muziekbibliotheek, uploads, AI-muziek, muziek uit eerdere projecten of muziek uitschakelen gebruiken."));
              }
            } catch {
              setNotice(en ? "Current TikTok trend data is unavailable. Existing music options stay available." : "Actuele TikTok-trenddata is niet beschikbaar. Bestaande muziekopties blijven beschikbaar.");
            }
            return;
          }
          let turn = local;
          if (local.patches.some((patch) => patch.value === "undo-last-concept")) {
            const undone = undoDraft();
            setNotice(undone ? local.summary : (en ? "There is no concept change to undo. Saved production versions stay." : "Er is geen conceptwijziging om terug te draaien. Opgeslagen productieversies blijven staan."));
            return;
          }
          const askModel = interpretationRoute(chatText, local) === "model";
          if (askModel && !recovered) try {
            const response = await fetch("/api/studio/customer-interpretation", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                message: chatText,
                earlier,
                live: true,
                task: local.source === "llm-required" ? "creative" : "simple",
                draft: {
                  musicVolume: base.musicVolume,
                  subtitle: base.subtitle,
                  spoken: base.spoken,
                  versionNumber: selection?.versionNumber ?? base.versionNumber,
                  pinned: base.pinned,
                },
                memory,
              }),
            });
            if (response.ok) {
              const body = await response.json() as { turn?: { source?: string } };
              if (body.turn?.source === "llm") turn = body.turn as typeof local;
            }
          } catch {
            turn = local;
          }
          const messageId = `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
          window.sessionStorage.setItem(threadKey, JSON.stringify(appendCustomerThread(earlierEntries, { id: messageId, text: chatText })));
          const legacy = window.sessionStorage.getItem(STUDIO_CUSTOMER_THREAD_KEY);
          if (legacy && !window.sessionStorage.getItem(`${STUDIO_CUSTOMER_THREAD_KEY}:archive`)) {
            window.sessionStorage.setItem(`${STUDIO_CUSTOMER_THREAD_KEY}:archive`, legacy);
          }
          window.sessionStorage.removeItem(STUDIO_CUSTOMER_THREAD_KEY);
          const patched = applyTurnToDraft(base, turn);
          if (turn.patches.length > 0 || turn.source === "llm") patched.notes = { ...patched.notes, Regie: turn.summary };
          let nextMemory: CustomerMemory = memory;
          if (turn.scenarios.length > 0) nextMemory = storeScenarios(nextMemory, turn.scenarios);
          const chosen = turn.patches.find((patch) => patch.setting === "scenarioVersion" && typeof patch.value === "string" && patch.value.length === 1);
          if (chosen) nextMemory = { ...nextMemory, selectedId: chosen.value as CustomerMemory["selectedId"] };
          window.sessionStorage.setItem(STUDIO_CUSTOMER_MEMORY_KEY, JSON.stringify(nextMemory));
          const directorIntent = planChatDirectorTurn({ message: chatText, earlier }).intent;
          const opensProposal = directorIntent === "new_idea"
            || directorIntent === "reuse_characters"
            || directorIntent === "reuse_voice"
            || directorIntent === "sequel"
            || directorIntent === "style_conversion"
            || directorIntent === "scene_scope"
            || directorIntent === "scene_tone"
            || directorIntent === "subtitles"
            || directorIntent === "logo"
            || directorIntent === "language_version"
            || directorIntent === "music_volume";
          if (!opensProposal && turn.questions.length > 0 && (turn.patches.length === 0 || turn.questions.some((question) => /bevestig|onthoud|zal ik|dit personage/i.test(question)))) {
            rememberDraft(patched);
            setNotice(turn.questions[0] ?? turn.summary);
            return;
          }
          if (/productieconcept blijft/.test(turn.summary)) {
            setNotice(turn.summary);
            return;
          }
          const director = planChatDirectorTurn({ message: chatText, earlier });
          window.sessionStorage.setItem("hc-chat-director", JSON.stringify(director));
          setDirectorChoices(director.choices);
          const storedDraft = (() => {
            try {
              return JSON.parse(window.localStorage.getItem(chatDraftStorageKey(currentChatDraftScope())) ?? "null") as ReturnType<typeof draftFromConversation> | null;
            } catch {
              return null;
            }
          })();
          const production = storedDraft
            ? draftFromConversation([...earlier, chatText], storedDraft)
            : draftFromConversation([...earlier, chatText]);
          rememberActiveChatDraft({ ...production, projectId: storedDraft?.projectId ?? production.projectId });
          const persistChat = fetch("/api/studio/customer-chat-draft", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              projectId: storedDraft?.projectId ?? undefined,
              messages: [...earlier, chatText],
              title: production.summary || "Studio-chatconcept",
              live: true,
            }),
          }).then((response) => response.json()).then((body: { projectId?: string; draft?: typeof production; followUpQuestion?: string | null }) => {
            if (body.draft) {
              const stored = { ...body.draft, projectId: body.projectId ?? body.draft.projectId };
              rememberActiveChatDraft(stored);
              if (stored.summary) {
                const reply = [stored.summary, body.followUpQuestion].filter(Boolean).join(" ");
                setNotice(reply);
                const nextReplies = stored.studioReplies?.length ? stored.studioReplies : [reply];
                window.sessionStorage.setItem("hc-studio-chat-replies", JSON.stringify(nextReplies));
              }
              return stored;
            }
            return production;
          }).catch(() => production);
          if (director.intent === "accept_prepare") {
            rememberDraft(patched);
            setNotice(director.summaryNl);
            void persistChat.then((ready) => {
              window.localStorage.setItem(chatDraftStorageKey(currentChatDraftScope(ready.projectId)), JSON.stringify(ready));
              router.push(filledTemplateHref(ready));
            });
            return;
          }
          const projectForCapability = storedDraft?.projectId ?? (requestsLocalMontage(chatText) ? (await persistChat).projectId : production.projectId);
          const montage = { assetIds: picks.filter((pick) => pick.item.kind !== "audio" && pick.item.previewUrl?.startsWith("/api/studio/library/media/")).map((pick) => pick.item.id),
            audioAssetId: picks.find((pick) => pick.item.kind === "audio")?.item.id ?? null };
          const capabilityTurn = await runChatCapabilityTurn({
            message: chatText,
            assetIds: picks.filter((pick) => pick.item.previewUrl?.startsWith("/api/studio/library/media/")).map((pick) => pick.item.id),
            audioAssetId: montage.audioAssetId,
            projectId: projectForCapability,
            text: patched.spoken || undefined,
          });
          if (capabilityTurn) {
            rememberDraft(patched);
            setNotice(capabilityTurn.reply);
            setPendingCapability(capabilityTurn.pending?.capabilityId === "montage_local" && !capabilityTurn.pending.sourceVersion
              ? { ...capabilityTurn.pending, montage } : capabilityTurn.pending ?? null);
            if (capabilityTurn.previewUrl) setChatPreviewUrl(capabilityTurn.previewUrl);
            void persistChat;
            return;
          }
          if (!selection && opensProposal) {
            rememberDraft(patched);
            const missing = production.missing.slice(0, 3).join(" ");
            setNotice([production.summary, missing ? `Nog nodig: ${missing}` : director.followUpQuestion].filter(Boolean).join(" "));
            void persistChat.then(() => router.push("/studio/app/proposal"));
            return;
          }
          void persistChat;
          if (director.changesMusicOnly || director.intent === "clothing" || director.intent === "flashback" || director.intent === "new_idea") {
            rememberDraft(patched);
            setNotice([production.summary || director.summaryNl, director.followUpQuestion].filter(Boolean).join(" "));
          }
          const message = composeCustomerMessage({
            title: selection?.title ?? null,
            versionNumber: selection?.versionNumber ?? null,
            prompt: patched.prompt || prompt,
            timecode: patched.timecode,
            spoken: patched.spoken,
            subtitle: patched.subtitle,
            onscreen: patched.onscreen,
            website: patched.website,
            notes: {
              ...patched.notes,
              ...(patched.musicVolume !== 1 ? { Muziekvolume: String(patched.musicVolume) } : {}),
              ...(attachments.length ? { Bestanden: attachments.map((file) => `${file.name} (${file.role}${file.text ? `: ${file.text.slice(0, 240)}` : ""})`).join("; ") } : {}),
            },
          });
          if (!message.trim()) return;
          rememberDraft(patched);
          const media = picks.find((pick) => pick.item.previewUrl?.startsWith("/api/studio/library/media/") && pick.item.kind !== "audio");
          const destination = customerChatDestination(message, Boolean(media));
          if (!selection && destination.to === "ask_media") {
            setNotice(en ? "Choose the video first. Your sentence stays here." : "Kies eerst de video. Je zin blijft hier staan.");
            return;
          }
          if (!selection && destination.to === "editor" && media) {
            router.push(studioLibraryMediaEditorHref(media.item.id, destination.focus));
            return;
          }
          const musicLine = selectedMusic
            ? `${en ? "Selected music" : "Gekozen muziek"}: ${selectedMusic.title} — ${selectedMusic.artist}${selectedMusic.clipDurationSeconds ? ` (${selectedMusic.clipDurationSeconds}s)` : ""}. ${message}`
            : message;
          window.sessionStorage.setItem(homePromptStorageKey(ensureProductionSessionId()), musicLine);
          if (selectedMusic) {
            try {
              const saved = await fetch("/api/studio/music-concept", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  music: selectedMusic,
                  request: musicLine,
                  title: selectedMusic.title,
                  references: picks.map((pick) => ({ kind: pick.item.kind, id: pick.item.id, name: pick.item.name })),
                }),
              });
              const savedBody = (await saved.json().catch(() => null)) as { ok?: boolean; projectId?: string } | null;
              if (savedBody?.ok && savedBody.projectId) {
                rememberMusicConceptId(savedBody.projectId);
                setNotice("");
                router.push(`/studio/app/proposal?musicConcept=${encodeURIComponent(savedBody.projectId)}`);
                return;
              }
            } catch {
              // The remembered music still opens the proposal.
            }
          }
          router.push("/studio/app/proposal");
          })();
        }}
      >
        {attachments.length > 0 ? (
        <ul className="s2-chips">
          {attachments.map((file) => (
            <li key={file.id} className="s2-chip">
              <strong title={file.name}>{file.name.length > 22 ? `${file.name.slice(0, 20)}…` : file.name}</strong>
              <span role="status">{file.error || (file.progress != null && file.progress < 100
                ? (file.progress === 99 ? (en ? "Saving and checking…" : "Opslaan en controleren…") : `${Math.round(file.progress)}%`)
                : customerRoleLabel(file.role, en ? "en" : "nl"))}</span>
              <button type="button" className="s2-quiet" disabled={file.progress != null && file.progress < 100} aria-label={en ? `Remove ${file.name}` : `Verwijder ${file.name}`} onClick={() => {
                if (file.libraryId) {
                  const key = studioChatSessionKey("hc-studio-chat-media", selection?.id);
                  writeChatMedia(window.sessionStorage, key, readChatMedia(window.sessionStorage, key).filter((row) => row.assetId !== file.libraryId));
                }
                setAttachments((current) => current.filter((item) => item.id !== file.id));
              }}>×</button>
            </li>
          ))}
        </ul>
      ) : null}
        <textarea
          ref={composerRef}
          name="q"
          aria-label={selection ? (en ? "What do you want to change?" : "Wat wil je aanpassen?") : (en ? "Describe your idea" : "Beschrijf je idee")}
          value={chatText}
          onChange={(event) => {
            const value = event.target.value;
            if (selection) rememberDraft({ ...draft, prompt: value });
            else setPrompt(value);
          }}
          onPaste={(event) => {
            const files = [...event.clipboardData.files];
            if (!files.length) return;
            event.preventDefault();
            addFiles(files);
          }}
          placeholder={selection ? (en ? "What do you want to change?" : "Wat wil je aanpassen?") : (en ? "Describe your idea" : "Beschrijf je idee")}
        />
        <div className="s2-actions">
          <button className="s2-quiet" type="button" onClick={() => setRoleMenu(true)}>+ {en ? "Add" : "Toevoegen"}</button>
          <button className="s2-quiet" type="button" onClick={() => {
            setMarketplaceOpen(true);
            setMarketplaceNote("");
            void fetch(`/api/studio/homecheff-catalog?q=${encodeURIComponent(chatText)}`, { cache: "no-store" })
              .then(async (response) => {
                const body = (await response.json()) as { items?: MarketplaceItem[] };
                setMarketplaceItems(body.items ?? []);
              })
              .catch(() => {
                setMarketplaceItems([]);
                setMarketplaceNote(en ? "HomeCheff listings could not be loaded." : "HomeCheff-aanbod kon niet worden geladen.");
              });
          }}>{en ? "Use from HomeCheff" : "Gebruik vanuit HomeCheff"}</button>
          <button className="s2-primary" type="submit" disabled={attachments.some((file) => file.progress != null && file.progress < 100)}>{en ? "Send" : "Stuur"}</button>
        </div>
      </form>
      {notice ? <p>{notice}</p> : null}
      {pendingCapability ? (
        <p>
          <button className="s2-primary" type="button" onClick={() => {
            const step = pendingCapability;
            setPendingCapability(null);
            if (step.projectId && (step.sourceVersion || step.capabilityId === "montage_local")) {
              setMontageProjectId(step.projectId);
              setNotice(en ? "Confirming your private edit…" : "Studio bevestigt je privébewerking…");
            }
            void runChatCapabilityTurn({
              message: step.message,
              capabilityId: step.capabilityId,
              projectId: step.projectId,
              sourceVersion: step.sourceVersion,
              assetIds: step.montage?.assetIds,
              audioAssetId: step.montage?.audioAssetId,
              confirmed: true,
              consentConfirmed: /toestemming|consent/i.test(step.message),
            }).then((turn) => {
              if (!turn) return;
              setNotice(turn.reply);
              setPendingCapability(turn.retryable ? step : turn.pending ?? null);
              if (turn.job) setMontageJob(turn.job);
              else if (turn.previewUrl) setChatPreviewUrl(turn.previewUrl);
              if (turn.retryable) {
                setMontageJob(null);
                setMontageRefresh((value) => value + 1);
              }
            });
          }}>{en ? "Approve this step" : "Keur deze stap goed"}{pendingCapability.hc != null ? ` (${pendingCapability.hc} HC)` : ""}</button>
        </p>
      ) : null}
      {(() => {
        const projectId = selection?.id ?? montageProjectId;
        if (!projectId) return null;
        const job = montageJob?.projectId === projectId ? montageJob : null;
        return <LocalMontageProgress key={`${projectId}:${job?.id ?? "latest"}:${montageRefresh}`} projectId={projectId} initial={job} en={en} />;
      })()}
      {chatPreviewUrl ? (
        <p>
          {/\.(png|jpe?g|webp|gif)(\?|$)/i.test(chatPreviewUrl)
            ? <img src={chatPreviewUrl} alt="" style={{ width: "100%", maxWidth: 360 }} />
            : <video controls src={chatPreviewUrl} style={{ width: "100%", maxWidth: 360 }} />}
          {" "}
          <a href={`${chatPreviewUrl}${chatPreviewUrl.includes("?") ? "&" : "?"}download=1`}>{en ? "Download" : "Download"}</a>
        </p>
      ) : null}
      {directorChoices.length > 0 ? (
        <div className="s2-actions" aria-label={en ? "Choices" : "Keuzes"}>
          {directorChoices.map((choice) => (
            <button key={choice} type="button" className="s2-quiet" onClick={() => {
              if (selection) rememberDraft({ ...draft, prompt: choice });
              else setPrompt(choice);
            }}>{choice}</button>
          ))}
        </div>
      ) : null}
      {!selection ? (
        <section>
          <div className="s2-section-head">
            <h2>{en ? "Start from a preset" : "Start met een preset"}</h2>
            <Link href="/studio/app/presets?group=all">{en ? "See all presets" : "Bekijk alle presets"}</Link>
          </div>
          <div className="s2-preset-strip" aria-label={en ? "Presets" : "Presets"}>
            {studioPresetCards().slice(0, 12).map((preset) => (
              <Link key={preset.id} className="s2-preset-card" href={preset.href}>
                {preset.previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="s2-preset-thumb" src={preset.previewUrl} alt="" width={168} height={96} />
                ) : null}
                <strong>{preset.title}</strong>
                {studioPresetIsComingSoon(preset.id) ? <span className="s2-muted">{en ? "Coming soon" : "Binnenkort beschikbaar"}</span> : <span className="s2-muted">{en ? "Complete preset" : "Complete preset"}</span>}
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      {tiktokAllowed && tiktokChatTracks.length > 0 ? (
        <div className="s2-stack">
          {tiktokChatTracks.map((track) => {
            const preview = track.trendingSongClip?.previewUrl || track.previewUrl;
            const clipId = track.trendingSongClip?.songClipId || track.fullDurationSongClip?.songClipId;
            return (
              <article key={track.commercialMusicId || `${track.rankPosition}-${track.title}`} className="s2-row" style={{ alignItems: "center", gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <strong>{track.rankPosition}. {track.title}</strong>
                  <div className="s2-muted">{track.artist}</div>
                  {tiktokChatPlaying === clipId && preview ? <audio src={preview} controls autoPlay /> : null}
                </div>
                <button type="button" className="s2-quiet" disabled={!preview} onClick={() => setTiktokChatPlaying(clipId || null)}>{en ? "Preview" : "Beluisteren"}</button>
                <button type="button" className="s2-primary" disabled={!clipId} onClick={() => {
                  const clip = track.trendingSongClip ?? track.fullDurationSongClip;
                  if (!clip) return;
                  const music = selectedMusicFromTikTok({
                    title: track.title,
                    artist: track.artist,
                    previewUrl: clip.previewUrl || track.previewUrl,
                    songClipId: clip.songClipId,
                    commercialMusicId: track.commercialMusicId,
                    clipDurationSeconds: clip.duration,
                    rankPosition: track.rankPosition,
                    clipKind: track.trendingSongClip ? "trending" : "full",
                  });
                  rememberSelectedMusic(music);
                  setSelectedMusic(music);
                  void fetch("/api/studio/tiktok/choice", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      projectId: "default",
                      choice: {
                        commercialMusicId: track.commercialMusicId,
                        title: track.title,
                        artist: track.artist,
                        songClipId: clip.songClipId,
                        clipKind: track.trendingSongClip ? "trending" : "full",
                        previewUrl: clip.previewUrl || track.previewUrl,
                        previousMusicLabel: "existing-project-music",
                        selectedAt: new Date().toISOString(),
                        clipDurationSeconds: clip.duration,
                        rankPosition: track.rankPosition,
                      },
                    }),
                  }).then(() => setNotice(en ? `${track.title} is selected for Direct Post.` : `${track.title} is gekozen voor Direct Post.`));
                }}>{en ? "Choose" : "Kiezen"}</button>
              </article>
            );
          })}
        </div>
      ) : null}
      </div>
      <div className="s2-home-stage">
      {draft.timecode != null ? (
        <button type="button" className="s2-quiet" onClick={() => rememberDraft({ ...draft, timecode: null, timecodeEnd: null })}>
          {en ? "From" : "Vanaf"} {formatClock(draft.timecode)}{draft.timecodeEnd != null ? `–${formatClock(draft.timecodeEnd)}` : ""} ×
        </button>
      ) : null}
      {selection?.videoUrl ? (
        <div style={{ position: "relative" }}>
          <video
            ref={videoRef}
            key={selection.stems?.picture || selection.cleanUrl || selection.videoUrl}
            className="s2-player-compact"
            src={selection.videoUrl || selection.stems?.picture || selection.cleanUrl || undefined}
            controls
            playsInline
            preload="metadata"
            onLoadedMetadata={(event) => setVideoDuration(event.currentTarget.duration || 4)}
            onPlay={() => alignStems("play")}
            onPause={(event) => {
              setPausedAt(event.currentTarget.currentTime);
              alignStems("pause");
            }}
            onSeeked={() => alignStems("seek")}
            onTimeUpdate={(event) => setPlayhead(event.currentTarget.currentTime)}
            onError={() => setNotice(en ? "This video file could not be loaded." : "Dit videobestand kon niet worden geladen.")}
          />
          {selection.stems ? (
            <>
              <audio ref={voiceRef} src={selection.stems.voice} preload="auto" />
              <audio ref={musicRef} src={selection.stems.music} preload="auto" />
              {selection.stems.sfx ? <audio ref={effectRef} src={selection.stems.sfx} preload="auto" /> : null}
            </>
          ) : null}
          {(draft.onscreen.trim() || draft.subtitle.trim()) ? (
            <p style={{ position: "absolute", left: `${draft.textX * 100}%`, top: `${draft.textY * 100}%`, transform: "translate(-50%, -50%)", margin: 0, maxWidth: "86%", textAlign: "center", color: draft.textColor || "white", fontSize: `${12 + draft.textSize * 2}px`, textShadow: "0 1px 2px rgba(0,0,0,.8)", pointerEvents: "none" }}>
              {draft.onscreen.trim() || draft.subtitle}
            </p>
          ) : null}
          {draft.onscreen.trim() && draft.subtitle.trim() ? (
            <p style={{ position: "absolute", left: "50%", bottom: 12, transform: "translateX(-50%)", margin: 0, maxWidth: "86%", textAlign: "center", color: "white", fontSize: 16, textShadow: "0 1px 2px rgba(0,0,0,.8)", pointerEvents: "none" }}>
              {draft.subtitle}
            </p>
          ) : null}
          {selection.stems?.logo ? <img src={selection.stems.logo} alt="" style={{ position: "absolute", left: 8, bottom: 36, height: 28, pointerEvents: "none" }} /> : null}
          {draft.website.trim() && playhead > Math.max(0.4, videoDuration - 0.8) ? (
            <p style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", margin: 0, background: "rgba(0,0,0,.55)", color: "white", fontSize: 22, pointerEvents: "none" }}>{draft.website}</p>
          ) : null}
        </div>
      ) : null}
      {selection?.stems?.voice && recordedSpeechDrift(draft.spoken, draft.baselineSpoken) ? (
        <p className="s2-note">
          {en
            ? "You changed the spoken line. The voice take is now out of date. Do you want this line recorded again? A new take and the linked lip-sync have no customer price yet. Nothing is ordered. The original take stays."
            : "Je hebt de gesproken tekst aangepast. Het audiospoor is verouderd. Wil je deze zin opnieuw laten inspreken? Een nieuwe opname en de bijbehorende lipsync hebben nog geen klantprijs. Er wordt niets besteld. De oorspronkelijke opname blijft staan."}
        </p>
      ) : null}
      {selection?.bakedText ? <p className="s2-muted">{en ? "The words are burned into the picture. A new subtitle can be added. The burned words cannot be removed." : "De tekst zit in het beeld gebakken. Er kan een nieuwe ondertitel bij. De ingebakken tekst kan niet worden verwijderd."}</p> : null}
      {selection && selection.separateAudio === false ? <p className="s2-muted">{en ? "The exported file has one mixed audio track. Separate music and voice files stay attached to the project when they exist, and are not inside this file." : "Het geëxporteerde bestand heeft één gemengde audiotrack. Losse muziek en stemmen blijven aan het project gekoppeld wanneer ze bestaan, en zitten niet in dit bestand."}</p> : null}
      {selection && pausedAt != null ? (
        <button type="button" className="s2-quiet" onClick={() => {
          const cue = projects?.find((item) => item.id === selection.id)?.cues?.find((row) => pausedAt >= row.start && pausedAt < row.start + row.length);
          const sameText = draft.subtitle === draft.baselineSubtitle || draft.subtitle.trim() === "";
          if (draft.timecode != null && pausedAt > draft.timecode + 0.2) {
            rememberDraft({ ...draft, timecodeEnd: pausedAt, subtitle: cue && sameText ? cue.caption : draft.subtitle, lastTextTarget: cue ? "subtitle" : draft.lastTextTarget });
            return;
          }
          rememberDraft({
            ...draft,
            timecode: pausedAt,
            timecodeEnd: null,
            subtitle: cue && sameText ? cue.caption : draft.subtitle,
            lastTextTarget: cue ? "subtitle" : draft.lastTextTarget,
          });
        }}>{en ? `Use ${formatClock(pausedAt)}` : `Gebruik ${formatClock(pausedAt)}`}</button>
      ) : null}
      </div>
      <details className="s2-manual">
        <summary>{en ? "Edit manually" : "Handmatig aanpassen"}</summary>
        {MANUAL_GROUPS.map((group) => (
          <details key={group.id} className="s2-group">
            <summary>{en ? group.en : group.nl}</summary>
            <div className="s2-stack">
              {selection && group.id === "text" ? (
                <>
                  <label>{en ? "Spoken text" : "Gesproken tekst"}<input value={draft.spoken} onChange={(event) => rememberDraft({ ...draft, spoken: event.target.value })} /></label>
                  <label>{en ? "Subtitle" : "Ondertiteling"}<input value={draft.subtitle} onChange={(event) => rememberDraft({ ...draft, subtitle: event.target.value })} /></label>
                  <label>{en ? "Text on screen" : "Tekst in beeld"}<input value={draft.onscreen} onChange={(event) => rememberDraft({ ...draft, onscreen: event.target.value, lastTextTarget: "onscreen" })} /></label>
                  <label>{en ? "Font" : "Lettertype"}<input value={draft.font} onChange={(event) => rememberDraft({ ...draft, font: event.target.value })} /></label>
                  <label>{en ? "Text size" : "Tekstgrootte"}<input type="range" min={1} max={8} value={draft.textSize} onChange={(event) => rememberDraft({ ...draft, textSize: Number(event.target.value) })} /></label>
                  <label>{en ? "Text color" : "Tekstkleur"}<input value={draft.textColor} onChange={(event) => rememberDraft({ ...draft, textColor: event.target.value })} /></label>
                  <label>{en ? "Horizontal position" : "Positie horizontaal"}<input type="range" min={0} max={1} step={0.01} value={draft.textX} onChange={(event) => rememberDraft({ ...draft, textX: Number(event.target.value) })} /></label>
                  <label>{en ? "Vertical position" : "Positie verticaal"}<input type="range" min={0} max={1} step={0.01} value={draft.textY} onChange={(event) => rememberDraft({ ...draft, textY: Number(event.target.value) })} /></label>
                </>
              ) : null}
              {selection && group.id === "people" ? (
                <label>{en ? "Voice volume" : "Stemvolume"}<input type="range" min={0} max={1} step={0.01} value={draft.voiceVolume} onChange={(event) => rememberDraft({ ...draft, voiceVolume: Number(event.target.value) })} /></label>
              ) : null}
              {selection && group.id === "sound" ? (
                <>
                  <label>{en ? "Music volume" : "Muziekvolume"}<input type="range" min={0} max={1} step={0.01} value={draft.musicVolume} onChange={(event) => rememberDraft({ ...draft, musicVolume: Number(event.target.value) })} /></label>
                  <label>{en ? "Background sound" : "Achtergrondgeluid"}<input type="range" min={0} max={1} step={0.01} value={draft.ambienceVolume} onChange={(event) => rememberDraft({ ...draft, ambienceVolume: Number(event.target.value) })} /></label>
                  {tiktokAllowed ? <p><Link href="/studio/app/tiktok/music">{en ? "Trending on TikTok" : "Trending op TikTok"}</Link></p> : null}
                  <p className="s2-muted">{en ? "Existing library, uploads, AI music, earlier project music and mute stay available." : "Bibliotheek, uploads, AI-muziek, muziek uit eerdere projecten en muziek uitschakelen blijven beschikbaar."}</p>
                </>
              ) : null}
              {selection && group.id === "brand" ? (
                <>
                  <label>{en ? "Logo" : "Logo"}<input value={draft.logo} onChange={(event) => rememberDraft({ ...draft, logo: event.target.value })} /></label>
                  <label>{en ? "Website" : "Website"}<input value={draft.website} onChange={(event) => rememberDraft({ ...draft, website: event.target.value, endCard: event.target.value })} /></label>
                  <label>{en ? "End card" : "Eindkaart"}<input value={draft.endCard} onChange={(event) => rememberDraft({ ...draft, endCard: event.target.value })} /></label>
                  <label><input type="checkbox" checked={draft.followCta} onChange={(event) => rememberDraft({ ...draft, followCta: event.target.checked })} /> {en ? "Show follow line on the end card" : "Volgoproep op de eindkaart"}</label>
                  <label>{en ? "Follow line" : "Volgtekst"}<input value={draft.followCtaText} onChange={(event) => rememberDraft({ ...draft, followCtaText: event.target.value })} /></label>
                  <fieldset>
                    <legend>{en ? "HomeCheff Studio branding" : "HomeCheff Studio-branding"}</legend>
                    <label><input type="radio" name="studio-branding" checked={draft.studioCredit} onChange={() => rememberDraft({ ...draft, studioCredit: true })} /> {en ? "With subtle top-left credit" : "Met subtiele vermelding linksboven"}</label>
                    <label><input type="radio" name="studio-branding" checked={!draft.studioCredit} onChange={() => rememberDraft({ ...draft, studioCredit: false })} /> {en ? "Without Studio watermark" : "Zonder Studio-watermerk"}</label>
                    <p className="s2-muted">{en ? "The branding discount is prepared and not activated. Both choices currently keep the normal price. The credit stays visible in the branded export. Your own logo, subtitles and end card stay available either way." : "De brandingkorting is voorbereid en nog niet geactiveerd. Beide keuzes houden nu de normale prijs. De vermelding blijft zichtbaar in de branded export. Eigen logo, ondertiteling en eindkaart blijven in beide gevallen beschikbaar."}</p>
                    <p className="s2-muted">{en ? "Normal price: not yet set as a full customer package. Branding discount: 0 HC. Final price: same as the normal price." : "Normale prijs: nog niet vastgesteld als volledig klantpakket. Brandingkorting: 0 HC. Uiteindelijke prijs: gelijk aan de normale prijs."}</p>
                    <p><a href="/api/studio/approved-opening?file=onder-de-lampen-preview-v73.mp4&v=73">{en ? "Example of the branded export" : "Voorbeeld van de branded export"}</a></p>
                  </fieldset>
                </>
              ) : null}
              {group.notes.map((id) => {
                const field = manualFields.find((item) => item.id === id);
                if (!field) return null;
                return <label key={id}>{en ? field.en : field.nl}<input value={draft.notes[id] ?? ""} onChange={(event) => rememberDraft({ ...draft, projectId: selection ? draft.projectId : null, notes: { ...draft.notes, [id]: event.target.value } })} /></label>;
              })}
              {selection && group.id === "advanced" ? (
                <>
                  <div className="s2-actions">
                    <button type="button" className="s2-quiet" onClick={undoDraft}>{en ? "Undo" : "Ongedaan"}</button>
                    <button type="button" className="s2-quiet" onClick={redoDraft}>{en ? "Redo" : "Opnieuw"}</button>
                    <button type="button" className="s2-quiet" onClick={() => rememberDraft({ ...emptyDraft(draft.projectId, draft.versionId, draft.versionNumber), baselineSpoken: draft.baselineSpoken, baselineSubtitle: draft.baselineSubtitle })}>{en ? "Cancel changes" : "Wijzigingen annuleren"}</button>
                    <button type="button" className="s2-quiet" onClick={() => rememberDraft({ ...emptyDraft(draft.projectId, draft.versionId, draft.versionNumber), spoken: draft.baselineSpoken, subtitle: draft.baselineSubtitle, baselineSpoken: draft.baselineSpoken, baselineSubtitle: draft.baselineSubtitle, musicVolume: 1 })}>{en ? "Restore original" : "Origineel terug"}</button>
                  </div>
                  <div className="s2-timeline" aria-label={en ? "Timeline" : "Tijdlijn"}>
                    {(projects?.find((item) => item.id === selection.id)?.cues ?? []).map((cue) => (
                      <button key={`${cue.start}-${cue.caption}`} type="button" className="s2-cue" style={{ flexGrow: Math.max(cue.length, 0.4) }} onClick={() => rememberDraft({ ...draft, timecode: cue.start, subtitle: draft.subtitle === draft.baselineSubtitle ? cue.caption : draft.subtitle })}>{cue.caption}</button>
                    ))}
                  </div>
                  <p className="s2-muted">{en ? "Selecting a block sets the timecode. Dragging and trimming are not available yet." : "Een blok kiezen zet de tijdcode. Verslepen en inkorten zijn nog niet beschikbaar."}</p>
                  <p className="s2-muted">{(projects?.find((item) => item.id === selection.id)?.tracks ?? []).map((track) => `${track.label}: ${track.separate ? (en ? "separate file" : "los bestand") : (en ? "only in the export" : "alleen in de export")}`).join(" · ")}</p>
                </>
              ) : null}
            </div>
          </details>
        ))}
      </details>
      {picks.length > 0 ? (
        <ul className="s2-picks">
          {picks.map((pick) => (
            <li key={pick.slotId}>
              <span className="s2-thumb s2-thumb-sm">{pick.item.previewUrl ? <span style={{ background: `center / contain no-repeat url(${JSON.stringify(studioLibraryThumbUrl(pick.item.previewUrl) ?? pick.item.previewUrl)})` }} /> : null}</span>
              <span>{ROLES.find((role) => role.id === pick.slotId)?.[en ? "en" : "nl"] ?? pick.role}</span>
              <strong>{pick.item.name}</strong>
              <button type="button" className="s2-quiet" onClick={() => setPicking(ROLES.find((role) => role.id === pick.slotId) ?? null)}>{en ? "Replace" : "Vervangen"}</button>
              <button type="button" className="s2-quiet" aria-label={en ? "Remove" : "Verwijderen"} onClick={() => clearHomePick(pick.slotId)}>×</button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="s2-tiles">
        <button type="button" className="s2-tile" onClick={() => document.getElementById("studio-chat")?.scrollIntoView({ behavior: "smooth" })}>{en ? "From an idea" : "Vanuit een idee"}</button>
        <Link className="s2-tile" href="/studio/app/tiktok/music">{en ? "From music" : "Vanuit muziek"}</Link>
        <button type="button" className="s2-tile" onClick={() => {
          if (!tiktokAllowed) {
            setTrendNote(en ? "Current trend data is only available for authorized testers. No challenges or popularity numbers are invented." : "Actuele trendgegevens zijn alleen beschikbaar voor bevoegde testers. Er worden geen challenges of populariteitscijfers verzonnen.");
            return;
          }
          void fetch("/api/studio/tiktok/trending?country_code=NL&genre=ALL&date_range=7DAY", { cache: "no-store" })
            .then(async (response) => {
              const body = (await response.json()) as { ok?: boolean; tracks?: Array<{ title: string; artist: string; rankPosition: number }> };
              const tracks = body.tracks ?? [];
              if (!body.ok || tracks.length === 0) {
                setTrendNote(en ? "No measured TikTok music trends are available right now. Video trends are not claimed." : "Er zijn nu geen gemeten TikTok-muziektrends. Videotrends worden niet geclaimd.");
                return;
              }
              setTrendNote(`${en ? "Measured trending music" : "Gemeten trending muziek"}: ${tracks.slice(0, 3).map((track) => `${track.rankPosition}. ${track.title} — ${track.artist}`).join(" · ")}. ${en ? "These are music chart positions, not verified video challenges." : "Dit zijn posities in de muzieklijst, geen geverifieerde videochallenges."}`);
            })
            .catch(() => setTrendNote(en ? "Current TikTok trend data is unavailable." : "Actuele TikTok-trenddata is niet beschikbaar."));
        }}>{en ? "From a trend" : "Vanuit een trend"}</button>
        <Link className="s2-tile" href="/studio/app/presets?group=fun">Fun</Link>
        <Link className="s2-tile" href="/studio/app/library/media">{en ? "Photos" : "Foto’s"}</Link>
        <Link className="s2-tile" href="/studio/app/projects">Video</Link>
        <Link className="s2-tile" href="/studio/app/presets?group=business">{en ? "Ad" : "Reclame"}</Link>
        {tiktokAllowed ? <Link className="s2-tile" href="/studio/app/tiktok">{en ? "TikTok sandbox" : "TikTok-sandbox"}</Link> : null}
        {tiktokAllowed ? <Link className="s2-tile" href="/studio/app/tiktok/music">{en ? "TikTok music" : "TikTok-muziek"}</Link> : null}
      </div>
      {trendNote ? <p>{trendNote}</p> : null}
      <details className="s2-more">
        <summary>{en ? "More in Studio" : "Meer in Studio"}</summary>
        <p><Link href="/studio/app/beoordeling">{en ? "Compare the characters" : "Bekijk de personages naast elkaar"}</Link></p>
        <p><Link href="/studio/app/library/muziek">{en ? "Music library" : "Muziekbibliotheek"}</Link></p>
        <p>
          <button type="button" className="s2-quiet" onClick={() => {
            void fetch("/api/studio/music-concept", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ episode3: true, music: selectedMusic?.title === "A Very Reggae Christmas" ? selectedMusic : null }),
            }).then(async (response) => {
              const body = (await response.json()) as { ok?: boolean; projectId?: string; storyboardUrl?: string; concept?: { music?: SelectedMusic } };
              if (body.concept?.music) {
                rememberSelectedMusic(body.concept.music);
                setSelectedMusic(body.concept.music);
              }
              if (body.projectId) rememberMusicConceptId(body.projectId);
              if (body.ok && body.storyboardUrl) router.push(body.storyboardUrl);
            });
          }}>{en ? "Prepare O DENNENBOOM concept" : "Bereid concept O DENNENBOOM voor"}</button>
        </p>
        <div className="s2-stack">
          <p className="s2-muted">{en ? "Other music sources" : "Andere muziekbronnen"}</p>
          <Link className="s2-quiet" href="/studio/app/library">{en ? "Studio music library" : "Studio-muziekbibliotheek"}</Link>
          <label className="s2-field">
            <span>{en ? "Own music upload" : "Eigen muziekupload"}</span>
            <input type="file" accept="audio/*" onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              const previewUrl = URL.createObjectURL(file);
              const audio = new Audio(previewUrl);
              audio.addEventListener("loadedmetadata", () => {
                const music = selectedMusicFromLibrary({
                  title: file.name.replace(/\.[^.]+$/, ""),
                  artist: en ? "Own upload" : "Eigen upload",
                  durationSeconds: Number.isFinite(audio.duration) ? Math.round(audio.duration) : null,
                  previewUrl,
                  libraryAssetId: `upload:${file.name}`,
                  source: "own_upload",
                });
                rememberSelectedMusic(music);
                setSelectedMusic(music);
              });
            }} />
          </label>
        </div>
      </details>
      <h2>{en ? "Your videos" : "Jouw video’s"}</h2>
      {projects == null ? <p>{en ? "Loading projects…" : "Projecten laden…"}</p> : null}
      {projects?.length === 0 ? <p className="s2-muted">{en ? "No video yet. Start with Fun." : "Nog geen video. Begin met Fun."}</p> : null}
      <div
        className="s2-grid"
        id="studio-feed"
      >
        {projects
          ?.filter((project) => !project.sourceProjectId)
          .slice()
          .sort((a, b) => {
            const stamp = (item: Project) => [item.updatedAt ?? "", ...(projects.filter((row) => row.sourceProjectId === item.id).map((row) => row.updatedAt ?? ""))].sort().at(-1) ?? "";
            return stamp(b).localeCompare(stamp(a));
          })
          .slice(0, shown)
          .map((project) => {
          const card = customerProjectCard(project, projects);
          const chosen = projects.find((item) => item.id === card.hrefId) ?? project;
          const earlier = projects.filter((item) => item.sourceProjectId === project.id && item.id !== chosen.id);
          const editVersion = chosen.versionNumber && (chosen.videoUrl || chosen.previewKind === "video") ? chosen.versionNumber : null;
          return (
          <article key={project.id} className="s2-card">
            <div className="s2-vis">
              {chosen.posterUrl || (card.previewKind === "image" && card.previewUrl) ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={chosen.posterUrl || card.previewUrl || ""} alt="" loading="lazy" />
                </>
              ) : chosen.videoUrl ? (
                <video muted playsInline preload="metadata" src={chosen.videoUrl + "#t=0.15"} style={{width:"100%",height:"100%",objectFit:"cover"}}
                  onLoadedMetadata={({currentTarget:v}) => { if (Number.isFinite(v.duration)) v.currentTime = Math.min(.15,v.duration/2); }} />
              ) : (
                <div className="s2-muted" style={{ display: "grid", height: "100%", placeItems: "center" }}>{en ? "No preview" : "Geen voorbeeld"}</div>
              )}
            </div>
            <div className="s2-cap">
              <strong>{project.title || "Project"}</strong>
              {chosen.bundleName ? <div className="s2-muted">{chosen.bundleName}{chosen.series?.episode ? ` · ${en ? "episode" : "aflevering"} ${chosen.series.episode}` : ""}</div> : null}
              <div className="s2-muted">{chosen.versionNumber != null ? `v${chosen.versionNumber} · ` : ""}{chosen.durationSeconds ? `${Math.round(chosen.durationSeconds)}s · ` : ""}{customerProjectStatus({ status: card.status, sceneDecision: card.sceneDecision, locale })}</div>
            </div>
            <div className="s2-actions">
              {editVersion ? <Link className="s2-primary" href={studioEditorUrl(chosen.id, editVersion)}>{en ? "Edit" : "Bewerken"}</Link>
                : <button type="button" className="s2-primary" onClick={() => chooseProject(chosen)}>{en ? "Open" : "Openen"}</button>}
              {chosen.series?.characters?.length ? <button type="button" className="s2-quiet" onClick={() => startSequel(chosen)}>{en ? "Make a sequel" : "Maak een vervolg"}</button> : null}
              {chosen.videoUrl || (chosen.previewKind === "video" ? chosen.previewUrl : null) ? <a className="s2-quiet" href={`${chosen.videoUrl || chosen.previewUrl || ""}${(chosen.videoUrl || chosen.previewUrl || "").includes("?") ? "&" : "?"}download=1`}>{en ? "Download" : "Download"}</a> : null}
              {tiktokAllowed ? <Link className="s2-quiet" href="/studio/app/tiktok/export">{en ? "TikTok" : "TikTok"}</Link> : null}
            </div>
            <details>
              <summary className="s2-muted">{en ? "More" : "Meer"}</summary>
              <div className="s2-actions">
                {editVersion ? <button type="button" className="s2-quiet" onClick={() => chooseProject(chosen)}>{en ? "Open in chat" : "Open in chat"}</button> : null}
                <button type="button" className="s2-quiet" onClick={() => startTemplate(chosen)}>{en ? "Use as a basis" : "Gebruik als basis"}</button>
                <button type="button" className="s2-quiet" onClick={() => askAbout(chosen, en ? "Duplicate this project." : "Dupliceer dit project.")}>{en ? "Duplicate" : "Dupliceren"}</button>
                <button type="button" className="s2-quiet" onClick={() => askAbout(chosen, en ? "Compare this version with the previous one." : "Vergelijk deze versie met de vorige.")}>{en ? "Compare" : "Vergelijken"}</button>
                <button type="button" className="s2-quiet" onClick={() => askAbout(chosen, en ? "Restore the previous version as a new version." : "Zet de vorige versie terug als nieuwe versie.")}>{en ? "Restore" : "Herstellen"}</button>
                <button type="button" className="s2-quiet" onClick={() => askAbout(chosen, en ? "Make a new episode with the same characters." : "Maak een nieuwe aflevering met dezelfde personages.")}>{en ? "New episode" : "Nieuwe aflevering"}</button>
                {chosen.videoUrl || chosen.previewUrl ? <button type="button" className="s2-quiet" onClick={() => { const url = new URL(chosen.videoUrl || chosen.previewUrl || "", window.location.origin).toString(); if (navigator.share) void navigator.share({ title: chosen.title || "Video", url }); else void navigator.clipboard.writeText(url); }}>{en ? "Share" : "Delen"}</button> : null}
              </div>
            </details>
            {(earlier.length > 0 || (chosen.versions?.length ?? 0) > 1) ? (
              <details>
                <summary className="s2-muted">{en ? "Earlier versions" : "Eerdere versies"}</summary>
                {(chosen.versions ?? []).map((version) => (
                  <div key={version.id} className="s2-actions">
                    <button type="button" className="s2-quiet" onClick={() => chooseProject({ ...chosen, versionId: version.id, versionNumber: version.number, videoUrl: version.url, previewKind: "video", previewUrl: version.url, versions: [{ id: version.id, number: version.number, url: version.url, cleanUrl: version.cleanUrl }] })}>{`v${version.number}`}</button>
                    {version.url ? <Link className="s2-quiet" href={studioEditorUrl(chosen.id, version.number)}>{en ? "Edit" : "Bewerken"} v{version.number}</Link> : null}
                  </div>
                ))}
                {earlier.map((version) => (
                  <div key={version.id} className="s2-actions">
                    <button type="button" className="s2-quiet" onClick={() => chooseProject(version)}>{version.versionNumber != null ? `v${version.versionNumber}` : version.status}</button>
                    {version.videoUrl && version.versionNumber ? <Link className="s2-quiet" href={studioEditorUrl(version.id, version.versionNumber)}>{en ? "Edit" : "Bewerken"} v{version.versionNumber}</Link> : null}
                  </div>
                ))}
              </details>
            ) : null}
          </article>
          );
        })}
      </div>
      {projects && projects.filter((project) => !project.sourceProjectId).length > shown ? (
        <button type="button" className="s2-quiet" onClick={() => setShown((count) => count + 6)}>{en ? "Older videos" : "Oudere video’s"}</button>
      ) : null}
      {roleMenu || pending ? (
        <div className="s2-sheet-back" role="presentation" onClick={() => { setRoleMenu(false); clearPending(); }}>
          <div className="s2-sheet" role="dialog" aria-modal="true" aria-label={en ? "Add" : "Toevoegen"} onClick={(event) => event.stopPropagation()}>
            <div className="s2-handle" />
            <div className="s2-stack">
              {roleNote ? <p className="s2-note">{roleNote}</p> : null}
              <label className="s2-row">
                <span>{en ? "File from this computer" : "Bestand van deze computer"}</span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,audio/*,.txt,.md,.csv,.pdf,.docx"
                  hidden
                  onChange={(event) => {
                    const files = [...(event.target.files ?? [])];
                    event.target.value = "";
                    addFiles(files);
                    setRoleMenu(false);
                  }}
                />
              </label>
              {ROLES.map((role) => (
                <button key={role.id} type="button" className="s2-row" onClick={() => {
                  if (pending) {
                    if (!itemFitsRole(pending, role.role)) {
                      setRoleNote(en ? "That file does not fit this role." : "Dit bestand past niet bij deze rol.");
                      return;
                    }
                    replaceHomePick(role.id, role.role, pending);
                    clearPending();
                    setRoleMenu(false);
                    setRoleNote("");
                    return;
                  }
                  setRoleMenu(false);
                  setPicking(role);
                }}>
                  <span>{en ? role.en : role.nl}</span>
                </button>
              ))}
            </div>
            <button type="button" className="s2-quiet" onClick={() => { setRoleMenu(false); clearPending(); }}>{en ? "Cancel" : "Annuleren"}</button>
          </div>
        </div>
      ) : null}
      {marketplaceOpen ? (
        <div className="s2-sheet-back" role="presentation" onClick={() => setMarketplaceOpen(false)}>
          <div className="s2-sheet" role="dialog" aria-modal="true" aria-label={en ? "Use from HomeCheff" : "Gebruik vanuit HomeCheff"} onClick={(event) => event.stopPropagation()}>
            <div className="s2-handle" />
            <h2>{en ? "Use from HomeCheff" : "Gebruik vanuit HomeCheff"}</h2>
            <p className="s2-muted">{en ? "Own listings can be reused. Public visibility is not permission for commercial reuse." : "Eigen aanbod mag je hergebruiken. Publieke zichtbaarheid is geen toestemming voor commercieel hergebruik."}</p>
            {marketplaceNote ? <p className="s2-note">{marketplaceNote}</p> : null}
            {marketplaceItems == null ? <p>{en ? "Loading…" : "Laden…"}</p> : null}
            {marketplaceItems && marketplaceItems.length === 0 ? <p>{en ? "No HomeCheff listings found for this account." : "Geen HomeCheff-aanbod gevonden voor dit account."}</p> : null}
            <div className="s2-stack">
              {(marketplaceItems ?? []).map((item) => (
                <button key={`${item.kind}:${item.id}`} type="button" className="s2-row" disabled={!mayUseMarketplaceItem(item.rights)} onClick={() => {
                  const hint = marketplacePromptHint([item], chatText || item.title);
                  setPrompt(hint ? `${chatText ? `${chatText} ` : ""}${hint}` : `${chatText} ${item.title}`.trim());
                  setMarketplaceOpen(false);
                }}>
                  <span>{item.title}</span>
                  <span className="s2-muted">{item.rights === "own_material" ? (en ? "Own material" : "Eigen materiaal") : item.rights === "recorded_promo_permission" ? (en ? "Promo permission" : "Promotietoestemming") : (en ? "No reuse permission" : "Geen hergebruiktoestemming")}</span>
                </button>
              ))}
            </div>
            <button type="button" className="s2-quiet" onClick={() => setMarketplaceOpen(false)}>{en ? "Cancel" : "Annuleren"}</button>
          </div>
        </div>
      ) : null}
      {picking ? (
        <LibraryPicker
          role={picking.role}
          locale={locale}
          onClose={() => setPicking(null)}
          onUse={(item) => {
            const slotId = `${picking.id}:${item.id}`;
            if (readPicks().some((pick) => pick.slotId === slotId)) clearHomePick(slotId);
            else replaceHomePick(slotId, picking.role, item);
          }}
          selectedIds={picks.filter((pick) => pick.role === picking.role).map((pick) => pick.item.id)}
        />
      ) : null}
    </main>
  );
}
