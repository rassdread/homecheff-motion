import { customerThreadStorageKey } from "@/lib/studio-2-customer-intent";
import { STUDIO_SELECTION_KEY } from "@/lib/studio-2-customer-draft";
import { STUDIO_FILM_CONCEPT_KEY } from "@/lib/studio-film-concept";
import { startFreshProductionSession, studioChatSessionKey } from "@/lib/studio-chat-production-draft";
import { writeChatMedia, type ChatMediaCard } from "@/lib/studio-chat-media";
import { customerCharacterMediaUrl, customerLibraryMediaUrl } from "@/lib/studio-media-classification";
import type { StudioPresetCard } from "@/lib/studio-preset-catalog";
import { presetDefaultMessage, studioPresetRecipe } from "@/lib/studio-preset-recipe";

export type PresetUpload = { field: string; assetId: string; fileName: string; kind?: "image" | "video" | "audio" | "character" };
export type PresetChatAsset = { id: string; title: string; mimeType: string | null; durationSeconds?: number | null; kind?: "image" | "video" | "audio" | "character" };
const PRESET_CHAT_KEY = "hc-studio-chat-preset";

export function readPresetChatId(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(studioChatSessionKey(PRESET_CHAT_KEY));
}

export function studioPresetProposalHref(presetId = readPresetChatId()): string {
  return presetId ? `/studio/app/proposal?${new URLSearchParams({ preset: presetId })}` : "/studio/app/proposal";
}

export function presetUploadFieldKinds(field: string): Array<"image" | "video" | "audio"> {
  if (/muziek|stem|voice-over/i.test(field)) return ["audio"];
  if (/foto|kleding|logo|personage/i.test(field)) return ["image"];
  return ["image", "video", "audio"];
}

export function presetChatHandoff(input: {
  preset: Pick<StudioPresetCard, "id" | "title" | "description">;
  title: string;
  businessName: string;
  uploads: PresetUpload[];
  assets: PresetChatAsset[];
  en: boolean;
  personalize?: boolean;
}): { presetId: string; message: string; media: ChatMediaCard[] } | null {
  const { preset, en } = input;
  const assets = new Map(input.assets.map((asset) => [asset.id, asset]));
  const media: ChatMediaCard[] = [];
  for (const upload of input.uploads) {
    const asset = assets.get(upload.assetId);
    const mimeType = asset?.mimeType ?? (asset?.kind === "character" ? "image/png" : null);
    const kind = asset?.kind === "character" ? "character" : mimeType?.split("/")[0];
    if (!asset || (kind !== "image" && kind !== "video" && kind !== "audio" && kind !== "character")) return null;
    if (kind !== "character" && !presetUploadFieldKinds(upload.field).includes(kind)) return null;
    if (kind === "character" && !/foto|personage/i.test(upload.field)) return null;
    if (media.some((item) => item.assetId === asset.id)) continue;
    const role = /kleding/i.test(upload.field) ? "outfit" : /product/i.test(upload.field) ? "product"
      : /stadion|locatie|achtergrond/i.test(upload.field) ? "reference" : undefined;
    media.push({
      assetId: asset.id, kind, mimeType, role, fileName: upload.fileName || asset.title,
      durationSeconds: asset.durationSeconds ?? null,
      previewUrl: kind === "character" ? customerCharacterMediaUrl({ characterId: asset.id, kind: "portrait" }) : customerLibraryMediaUrl(asset.id),
      progress: 100, state: "ready",
    });
  }
  const hasPhoto = media.some((item) => (item.kind === "image" || item.kind === "character") && !item.role);
  const idea = preset.id === "goal_celebration"
    ? en
      ? `I want a goal celebration video in a football stadium${hasPhoto ? " featuring the person in my attached photo" : ""}.`
      : `Ik wil een video van een doelpuntviering in een voetbalstadion${hasPhoto ? ", met de persoon op mijn bijgevoegde foto" : " waarin ik zelf juich"}.`
    : en ? `I want to make a video using the ${preset.title} preset. ${preset.description}.`
      : `Ik wil een video maken met de preset ${preset.title}. ${preset.description}.`;
  const title = input.title.trim() !== preset.title ? input.title.trim() : "";
  const business = input.businessName.trim();
  const recipe = studioPresetRecipe(preset.id);
  const defaults = recipe && !input.personalize ? presetDefaultMessage(recipe, en) : "";
  const ask = recipe && input.personalize
    ? (en ? "Ask me the short personalisation questions for this preset before the final price." : "Stel eerst de korte personalisatievragen van deze preset, vóór de definitieve prijs.")
    : "";
  const message = [idea, defaults, ask, title ? `${en ? "Title" : "Titel"}: ${title}` : "", business ? `${en ? "Business" : "Bedrijf"}: ${business}` : ""].filter(Boolean).join("\n");
  return { presetId: preset.id, message, media };
}

/** Call only after verifying selected asset IDs under the active customer account. */
export function startPresetChat(handoff: NonNullable<ReturnType<typeof presetChatHandoff>>): string {
  const sessionId = startFreshProductionSession();
  const storage = window.sessionStorage;
  storage.removeItem(STUDIO_SELECTION_KEY);
  storage.removeItem(STUDIO_FILM_CONCEPT_KEY);
  storage.setItem(studioChatSessionKey(PRESET_CHAT_KEY), handoff.presetId);
  storage.setItem(customerThreadStorageKey(null, sessionId), JSON.stringify([{ id: "preset", text: handoff.message }]));
  writeChatMedia(storage, studioChatSessionKey("hc-studio-chat-media"), handoff.media);
  return studioPresetProposalHref(handoff.presetId);
}
