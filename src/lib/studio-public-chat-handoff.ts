export const STUDIO_PUBLIC_CHAT_RETURN_TO = "/studio/app?resume=public-chat";
export const STUDIO_PUBLIC_CHAT_PROPOSAL = "/studio/app/proposal?source=public-chat";
export const STUDIO_PUBLIC_CHAT_DRAFT_KEY = "hc-studio-public-chat-draft";
export const STUDIO_PUBLIC_CHAT_MAX_MESSAGE = 400;

const DRAFT_TTL_MS = 60 * 60 * 1000;

type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type PublicChatDraft = { prompt: string; locale?: "nl" | "en" };

export function storePublicChatDraft(storage: DraftStorage, { prompt, locale }: PublicChatDraft, now = Date.now()): void {
  if (!prompt.trim() || prompt.length > STUDIO_PUBLIC_CHAT_MAX_MESSAGE) throw new Error("Invalid Studio chat draft");
  storage.setItem(STUDIO_PUBLIC_CHAT_DRAFT_KEY, JSON.stringify({ prompt, locale, savedAt: now }));
}

export function takePublicChatDraft(storage: DraftStorage, now = Date.now()): PublicChatDraft | null {
  const raw = storage.getItem(STUDIO_PUBLIC_CHAT_DRAFT_KEY);
  if (!raw) return null;
  storage.removeItem(STUDIO_PUBLIC_CHAT_DRAFT_KEY);
  try {
    const data = JSON.parse(raw) as { prompt?: unknown; locale?: unknown; savedAt?: unknown } | null;
    if (!data || typeof data.prompt !== "string" || !data.prompt.trim() || data.prompt.length > STUDIO_PUBLIC_CHAT_MAX_MESSAGE
      || typeof data.savedAt !== "number" || !Number.isFinite(data.savedAt)
      || data.savedAt > now || now - data.savedAt > DRAFT_TTL_MS) return null;
    const locale = data.locale === "nl" || data.locale === "en" ? data.locale : undefined;
    return { prompt: data.prompt.trim(), locale };
  } catch {
    return null;
  }
}

export function publicChatQuoteState(input: {
  currentKey: string;
  quotedKey: string;
  totalHc?: number | null;
  availableHc?: number | null;
}): "pending" | "insufficient" | "ready" {
  const { currentKey, quotedKey, totalHc, availableHc } = input;
  if (!currentKey || currentKey !== quotedKey || typeof totalHc !== "number" || !Number.isFinite(totalHc) || totalHc < 0
    || typeof availableHc !== "number" || !Number.isFinite(availableHc) || availableHc < 0) return "pending";
  return availableHc < totalHc ? "insufficient" : "ready";
}
