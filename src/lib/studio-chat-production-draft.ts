/**
 * Persistent Studio chat draft.
 * Creative scenes come from a model proposal or a stored conversation.
 * Generic words never unlock a fixed industry story.
 * Preparing a template never starts paid production.
 */

import { quoteMotion1080p } from "@/lib/studio-2-customer-prices";

export type ChatScene = {
  id: string;
  action: string;
  speaker: string | null;
  line: string | null;
};

export type ChatProposal = {
  id: string;
  title: string;
  summary: string;
};

export type ChatUpload = {
  field: string;
  assetId: string;
  fileName: string;
};

export type ChatProductionDraft = {
  idea: string;
  summary: string;
  business: string | null;
  audience: string | null;
  goal: string | null;
  humor: string | null;
  scenes: ChatScene[];
  characters: string[];
  location: string | null;
  clothing: string | null;
  voices: string[];
  music: string | null;
  durationSeconds: number | null;
  visualMix: string | null;
  missing: string[];
  templateId: string;
  estimatedUsd: number;
  estimatedHc: number;
  proposals: ChatProposal[];
  chosenProposalId: string | null;
  uploads: ChatUpload[];
  conversation: string[];
  studioReplies?: string[];
  repliesByTurn?: boolean;
  projectId: string | null;
  paidStarted: false;
  source: "customer" | "model" | "simulation";
};

export type CreativeModelProposal = {
  summary: string;
  business?: string | null;
  audience?: string | null;
  goal?: string | null;
  humor?: string | null;
  location?: string | null;
  music?: string | null;
  characters?: string[];
  voices?: string[];
  missing?: string[];
  templateId?: string;
  scenes?: ChatScene[];
  proposals?: ChatProposal[];
  followUpQuestion?: string | null;
};

const CONTEXT_TURNS = 8;
const SESSION_KEY = "hc-studio-production-session";

export function emptyChatProductionDraft(): ChatProductionDraft {
  return {
    idea: "",
    summary: "",
    business: null,
    audience: null,
    goal: null,
    humor: null,
    scenes: [],
    characters: [],
    location: null,
    clothing: null,
    voices: [],
    music: null,
    durationSeconds: null,
    visualMix: null,
    missing: [],
    templateId: "business-location",
    estimatedUsd: 0,
    estimatedHc: 0,
    proposals: [],
    chosenProposalId: null,
    uploads: [],
    conversation: [],
    studioReplies: [],
    projectId: null,
    paidStarted: false,
    source: "customer",
  };
}

export function compactChatContext(messages: string[], draft?: ChatProductionDraft | null): {
  summary: string;
  recent: string[];
  omitted: number;
} {
  const recent = messages.slice(-CONTEXT_TURNS);
  return {
    summary: draft?.summary || draft?.idea || "",
    recent,
    omitted: Math.max(0, messages.length - recent.length),
  };
}

export function estimateChatDraftCost(draft: ChatProductionDraft): { usd: number; hc: number } {
  const sceneSeconds = Math.min(16, Math.max(4, draft.scenes.length * 4 || 8));
  const quote = quoteMotion1080p(sceneSeconds);
  return { usd: quote.providerUsd, hc: quote.technicalHc };
}

function withCost(draft: ChatProductionDraft): ChatProductionDraft {
  const cost = estimateChatDraftCost(draft);
  return { ...draft, estimatedUsd: cost.usd, estimatedHc: cost.hc, paidStarted: false };
}

function missingFrom(draft: ChatProductionDraft): string[] {
  const missing = [...draft.missing];
  if (!draft.business && !missing.includes("Bedrijfsnaam")) missing.push("Bedrijfsnaam");
  if (!draft.location && !missing.includes("Locatiefoto")) missing.push("Locatiefoto");
  if (!draft.scenes.length && !missing.includes("Wat de kijker moet onthouden")) missing.push("Wat de kijker moet onthouden");
  return missing;
}

function applyFollowUp(draft: ChatProductionDraft, text: string): ChatProductionDraft {
  const next = { ...draft, scenes: draft.scenes.map((scene) => ({ ...scene })), voices: [...draft.voices], characters: [...draft.characters] };
  if (/tweede/i.test(text) && next.proposals[1]) {
    next.chosenProposalId = next.proposals[1].id;
    next.summary = next.proposals[1].summary;
  }
  if (/eerste einde|toch liever het eerste/i.test(text) && next.proposals[0]) {
    next.chosenProposalId = next.proposals[0].id;
    next.summary = next.proposals[0].summary;
  }
  if (/eigen winkel|eigen locatie|eigen zaak|echte locatie|foto'?s/i.test(text) && /locatie|winkel|zaak|foto/i.test(text)) {
    next.location = next.location || "eigen bedrijfslocatie";
    next.templateId = "business-location";
    if (!next.missing.includes("Locatiefoto")) next.missing.push("Locatiefoto");
  }
  if (/eigenaar zelf in beeld|eigenaar in beeld/i.test(text)) {
    if (!next.characters.includes("eigenaar")) next.characters.push("eigenaar");
    if (next.scenes.length) next.scenes[0] = { ...next.scenes[0]!, action: `${next.scenes[0]!.action} De eigenaar komt zelf in beeld.`.trim() };
  }
  if (/grappiger/i.test(text) && next.scenes.length) {
    const second = /tweede scène|tweede scene|scène 2|scene 2/i.test(text) ? next.scenes[1] ?? next.scenes[next.scenes.length - 1]! : next.scenes[next.scenes.length - 1]!;
    second.action = `${second.action} Deze scène wordt grappiger.`.trim();
    next.humor = next.humor ? `${next.humor} De gevraagde scène is grappiger.` : "De gevraagde scène is grappiger.";
  }
  if (/laatste scène korter|laatste scene korter/i.test(text) && next.scenes.length) {
    const last = next.scenes[next.scenes.length - 1]!;
    last.action = `${last.action} Deze scène wordt korter.`.trim();
  }
  if (/andere trui|andere kleding/i.test(text)) next.clothing = text;
  if (/dezelfde vrouw als vorige keer/i.test(text) && !next.characters.includes("dezelfde vrouw")) {
    next.characters.push("dezelfde vrouw");
  }
  if (/alleen de eigenaar praten/i.test(text) && next.scenes.length) {
    next.scenes = next.scenes.map((scene) => ({ ...scene, speaker: "eigenaar" }));
    next.voices = ["eigenaar"];
  }
  if (/persoon op de achtergrond weg/i.test(text) && next.scenes.length) {
    const last = next.scenes[next.scenes.length - 1]!;
    last.action = `${last.action} De persoon op de achtergrond is weg.`.trim();
  }
  if (/echte winkel|mijn echte winkel|echte locatie/i.test(text)) {
    next.location = next.location || "eigen winkel";
    next.templateId = "business-location";
    if (!next.missing.includes("Locatiefoto")) next.missing.push("Locatiefoto");
  }
  if (/realistisch blijven|cartoon zijn|mascottes mogen cartoon/i.test(text)) {
    next.visualMix = "realistische eigenaar, cartoonmascottes";
  }
  const durationMatch = text.match(/maximaal\s+(\d+)\s+seconden|(\d+)\s+seconden/i);
  if (durationMatch) {
    const seconds = Number(durationMatch[1] || durationMatch[2]);
    const openingFragment = /opening|fragment|eerste shot|transformatieclip/i.test(text) && seconds <= 8;
    if (!openingFragment || next.durationSeconds == null || next.durationSeconds <= 8) {
      next.durationSeconds = openingFragment && next.durationSeconds && next.durationSeconds > 8 ? next.durationSeconds : seconds;
    }
  }
  if (/vrouw inspreken|laatste zin door een vrouw|vrouw zegt de laatste zin/i.test(text) && next.scenes.length) {
    const last = next.scenes[next.scenes.length - 1]!;
    last.speaker = "vrouw";
    if (!next.voices.includes("vrouw")) next.voices.push("vrouw");
  }
  if (/muziek zachter wanneer ik praat|muziek zachter tijdens het praten|zachter tijdens spraak/i.test(text)) {
    next.music = next.music ? `${next.music}; zachter tijdens spraak` : "zachter tijdens spraak";
  }
  if (/rustige kerstreggae/i.test(text)) next.music = "Rustige kerstreggae";
  if (/tropische caribbean christmas/i.test(text)) next.music = "Tropische Caribbean Christmas";
  if (/grappige kerstreggae/i.test(text)) next.music = "Grappige kerstreggae";
  if (/zonder muziek/i.test(text)) next.music = "Zonder muziek";
  if (/eigen muziek toevoegen/i.test(text)) next.music = "Eigen muziek";
  if (/bestaande muziek gebruiken|gebruik dezelfde muziek/i.test(text)) next.music = next.music || "Bestaande muziek";
  if (/nieuwe muziek laten maken|ik wil juist andere muziek/i.test(text)) next.music = "Nieuwe muziek";
  if (/foto alleen voor de locatie/i.test(text)) {
    next.location = next.location || "aangeleverde locatiefoto";
    if (!next.missing.includes("Locatiefoto alleen voor de locatie")) next.missing.push("Locatiefoto alleen voor de locatie");
  }
  const speakerMatch = text.match(/laat mijn ([a-zA-ZÀ-ÿ' ]+?) de laatste zin zeggen/i);
  if (speakerMatch && next.scenes.length) {
    const speaker = speakerMatch[1]!.trim();
    const last = next.scenes[next.scenes.length - 1]!;
    last.speaker = speaker;
    if (!next.voices.includes(speaker)) next.voices.push(speaker);
    if (!next.characters.includes(speaker)) next.characters.push(speaker);
  }
  if (/serie/i.test(text)) next.goal = next.goal || "een serie";
  if (/andere kleding|nieuwe kleding|outfit/i.test(text)) next.clothing = text;
  return next;
}

export function applyCreativeProposal(draft: ChatProductionDraft, proposal: CreativeModelProposal, source: ChatProductionDraft["source"]): ChatProductionDraft {
  const next: ChatProductionDraft = {
    ...draft,
    summary: proposal.summary || draft.summary,
    business: proposal.business ?? draft.business,
    audience: proposal.audience ?? draft.audience,
    goal: proposal.goal ?? draft.goal,
    humor: proposal.humor ?? draft.humor,
    location: proposal.location ?? draft.location,
    music: proposal.music ?? draft.music,
    characters: proposal.characters?.length ? proposal.characters : draft.characters,
    voices: proposal.voices?.length ? proposal.voices : draft.voices,
    scenes: proposal.scenes?.length ? proposal.scenes : draft.scenes,
    proposals: proposal.proposals?.length ? proposal.proposals : draft.proposals,
    templateId: proposal.templateId || draft.templateId,
    missing: proposal.missing?.length ? proposal.missing : draft.missing,
    source,
  };
  next.missing = missingFrom(next);
  return withCost(next);
}

export function draftFromConversation(
  messages: string[],
  previous?: ChatProductionDraft | null,
  modelProposal?: CreativeModelProposal | null,
): ChatProductionDraft {
  let draft = previous
    ? {
      ...previous,
      scenes: previous.scenes.map((scene) => ({ ...scene })),
      characters: [...previous.characters],
      voices: [...previous.voices],
      missing: [...previous.missing],
      proposals: [...previous.proposals],
      uploads: [...previous.uploads],
      conversation: [...previous.conversation],
      studioReplies: [...(previous.studioReplies ?? [])],
    }
    : emptyChatProductionDraft();
  const incoming = messages.map((message) => message.trim()).filter(Boolean);
  const hasSavedPrefix = draft.conversation.every((message, index) => incoming[index] === message);
  for (const text of hasSavedPrefix ? incoming.slice(draft.conversation.length) : incoming) {
    if (!hasSavedPrefix && draft.conversation.includes(text)) continue;
    draft.conversation.push(text);
    if (/akkoord,? zet klaar|zet klaar/i.test(text)) continue;
    if (!draft.idea && text.length > 8) {
      draft.idea = text;
      draft.summary = `Je wilt een video over: ${text}`;
    }
    draft = applyFollowUp(draft, text);
  }
  if (modelProposal) draft = applyCreativeProposal(draft, modelProposal, modelProposal.scenes?.length ? "model" : draft.source);
  if (/\b(zonder muziek|geen muziek|without music|no (background )?music|muziek (eraf|weg))\b/i.test(incoming.at(-1) ?? "")) {
    draft.music = "Zonder muziek";
  }
  const concrete = /(foto|photo|commercial|reclame|aflevering|episode|personages|characters|logo|ondertitel|taalversie|scène|scene|realistische versie)/i.test(draft.idea);
  if (!draft.business && !draft.audience && draft.idea && !concrete) {
    draft.missing = missingFrom({
      ...draft,
      missing: ["Wat voor bedrijf of gelegenheid is dit?", "Wie is de doelgroep?", "Wat moet de kijker doen of onthouden?"],
    });
  } else {
    draft.missing = missingFrom(draft);
  }
  if (!draft.summary && draft.idea) draft.summary = draft.idea;
  return withCost(draft);
}

export function filledTemplateHref(draft: ChatProductionDraft): string {
  const query = new URLSearchParams({ template: draft.templateId });
  if (draft.projectId) query.set("projectId", draft.projectId);
  return `/studio/app/templates/filled?${query.toString()}`;
}

export function ensureProductionSessionId(): string {
  if (typeof window === "undefined") return "server";
  const existing = window.sessionStorage.getItem(SESSION_KEY);
  if (existing) return existing;
  const created = crypto.randomUUID();
  window.sessionStorage.setItem(SESSION_KEY, created);
  return created;
}

export function startFreshProductionSession(): string {
  if (typeof window === "undefined") return "server";
  const created = crypto.randomUUID();
  window.sessionStorage.setItem(SESSION_KEY, created);
  for (const key of ["hc-chat-director", "hc-studio-chat-replies", "hc-continuity-note", "hc-studio-home-picks", "hc-studio-pending-item"]) {
    window.sessionStorage.removeItem(key);
  }
  return created;
}

export function chatRepliesForTurns(draft: Pick<ChatProductionDraft, "conversation" | "studioReplies" | "repliesByTurn">): string[] {
  const replies = draft.studioReplies ?? [];
  if (draft.repliesByTurn || replies.length === draft.conversation.length) return replies;
  // Old drafts stored only non-empty replies, without the original turn IDs.
  return replies.length ? [...draft.conversation.slice(1).map(() => ""), replies.at(-1) ?? ""] : [];
}

export function studioChatSessionKey(name: string, projectId?: string | null): string {
  return `${name}:${currentStudioOwnerId()}:${ensureProductionSessionId()}:${projectId ?? "chat"}`;
}

export const STUDIO_OWNER_STORAGE_KEY = "hc-studio-owner-id";

export function bindStudioOwnerId(ownerId: string | null | undefined): void {
  if (typeof window === "undefined") return;
  const next = ownerId?.trim() || "";
  const previous = window.sessionStorage.getItem(STUDIO_OWNER_STORAGE_KEY) ?? "";
  if (previous && next && previous !== next) {
    startFreshProductionSession();
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith("hc-chat-production-draft:") || key.startsWith("hc-studio-draft:") || key.startsWith("hc-studio-home-prompt") || key.startsWith("hc-studio-customer-thread")) {
        window.localStorage.removeItem(key);
      }
    }
  }
  if (next) window.sessionStorage.setItem(STUDIO_OWNER_STORAGE_KEY, next);
  else window.sessionStorage.removeItem(STUDIO_OWNER_STORAGE_KEY);
}

export function currentStudioOwnerId(): string {
  if (typeof window === "undefined") return "server";
  return window.sessionStorage.getItem(STUDIO_OWNER_STORAGE_KEY)?.trim() || "local";
}

export function currentChatDraftScope(projectId?: string | null): { ownerId: string; projectId?: string | null; sessionId: string } {
  return { ownerId: currentStudioOwnerId(), projectId: projectId ?? null, sessionId: ensureProductionSessionId() };
}

export function chatDraftStorageKey(scope?: { ownerId?: string | null; projectId?: string | null; sessionId?: string | null }): string {
  const owner = scope?.ownerId?.trim() || (typeof window === "undefined" ? "server" : currentStudioOwnerId());
  const project = scope?.projectId?.trim();
  const session = scope?.sessionId?.trim() || (typeof window === "undefined" ? "server" : ensureProductionSessionId());
  if (project) return `hc-chat-production-draft:${owner}:${project}`;
  return `hc-chat-production-draft:${owner}:session:${session}`;
}

export function readScopedChatDraft<T>(scope?: { ownerId?: string | null; projectId?: string | null; sessionId?: string | null }): T | null {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(window.localStorage.getItem(chatDraftStorageKey(scope)) ?? "null") as T | null;
  } catch {
    return null;
  }
}

export function writeScopedChatDraft(draft: unknown, scope?: { ownerId?: string | null; projectId?: string | null; sessionId?: string | null }): void {
  if (typeof window === "undefined") return;
  const key = chatDraftStorageKey(scope);
  window.localStorage.setItem(key, JSON.stringify(draft));
  window.sessionStorage.setItem(key, JSON.stringify(draft));
}

export function rememberActiveChatDraft(draft: { projectId?: string | null }): void {
  writeScopedChatDraft(draft, currentChatDraftScope());
  if (draft.projectId) writeScopedChatDraft(draft, currentChatDraftScope(draft.projectId));
}

export function readActiveChatDraft<T extends { projectId?: string | null }>(): T | null {
  const session = readScopedChatDraft<T>(currentChatDraftScope());
  const projectId = session?.projectId?.trim();
  if (!projectId) return session;
  return readScopedChatDraft<T>(currentChatDraftScope(projectId)) ?? session;
}

export function christmasLogicAllowed(context: string): boolean {
  return /o dennenboom|aflevering 3|homecheff-serie|kerstbezoek/i.test(context);
}

export function hardcodedStoryFallbackPresent(source: string): boolean {
  return /klein beetje eraf|kapsalon\.|0\.42/.test(source);
}
