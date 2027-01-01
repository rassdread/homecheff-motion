import { productCommercialRequest } from "./studio-product-commercial";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import { quoteLiveCustomerProduction } from "@/lib/studio-live-customer-quote";
import { planLiveShots } from "@/lib/studio-live-shot-plan";
import { liveProductionWantsNewMusic } from "@/lib/studio-music-intent";

export type ChatExecutionReference = {
  kind: string;
  id: string;
  name?: string;
};

export type ChatExecutionCharacter = { id: string; name: string };

const LIVE_LIBRARY_KINDS = new Set(["character", "location", "prop", "brand"]);
const MAX_LIVE_SHOT_SECONDS = 16;
const MAX_LIVE_SHOTS = 16;
const MAX_LIVE_PRODUCTION_SECONDS = MAX_LIVE_SHOTS * MAX_LIVE_SHOT_SECONDS;

function plannedSeconds(shots: Array<{ seconds: number }>): number {
  return shots.reduce((sum, shot) => sum + shot.seconds, 0);
}

/** Public chat can order the existing live production chain when the renderer can honour the brief. */
export function legacyChatExecution(
  messages: string[],
  references: ChatExecutionReference[] | number = 0,
  title?: string | null,
  characters: ChatExecutionCharacter[] = [],
) {
  const intent = readCustomerIntent(messages.join("\n"));
  const refs = Array.isArray(references) ? references : [];
  if (productCommercialRequest(messages, refs)) return { blocked: "SOURCE_HANDOFF_UNAVAILABLE" } as const;
  const referenceCount = Array.isArray(references) ? references.length : references;
  if (intent.deliverable !== "video" || intent.workflow !== "new_video") return { blocked: "DELIVERABLE_UNAVAILABLE" } as const;
  if (!/\b(?:video|film|filmpje|commercial|reclame|muziekvideo|music video|verhaal|story|clip|animatie|animation|sc[eè]ne|shot|aflevering|episode)\b/i.test(messages.join("\n"))) {
    return { blocked: "DELIVERABLE_UNAVAILABLE" } as const;
  }
  if (intent.needsExistingMedia || intent.creativeFocus === "sport") {
    return { blocked: "SOURCE_HANDOFF_UNAVAILABLE" } as const;
  }
  if (intent.imageToVideo && refs.every((item) => item.kind !== "character" && item.kind !== "prop" && item.kind !== "location")) {
    return { blocked: "SOURCE_HANDOFF_UNAVAILABLE" } as const;
  }
  if (!Array.isArray(references) && referenceCount) {
    return { blocked: "SOURCE_HANDOFF_UNAVAILABLE" } as const;
  }
  if (refs.some((item) => !LIVE_LIBRARY_KINDS.has(item.kind))) {
    return { blocked: "SOURCE_HANDOFF_UNAVAILABLE" } as const;
  }
  if (intent.aspect === "16:9") {
    return { blocked: "EXACT_OUTPUT_UNAVAILABLE" } as const;
  }
  if (intent.exclusions.some((item) => item === "branding" || item === "onscreen_text")) {
    return { blocked: "EXACT_OUTPUT_UNAVAILABLE" } as const;
  }
  const selectedCharacters = [
    ...characters,
    ...refs.filter((item) => item.kind === "character" && item.name).map((item) => ({ id: item.id, name: item.name! })),
  ].filter((item, index, all) => all.findIndex((row) => row.id === item.id) === index);
  const plan = planLiveShots({ messages, title, characters: selectedCharacters.length ? selectedCharacters : undefined });
  const totalSeconds = plannedSeconds(plan.shots);
  if (intent.seconds != null && (intent.seconds < 2 || intent.seconds > MAX_LIVE_PRODUCTION_SECONDS)) {
    return { blocked: "EXACT_OUTPUT_UNAVAILABLE" } as const;
  }
  if ((intent.singleScene || intent.exclusions.includes("cuts")) && (intent.seconds ?? totalSeconds) > MAX_LIVE_SHOT_SECONDS) {
    return { blocked: "EXACT_OUTPUT_UNAVAILABLE" } as const;
  }
  if (intent.seconds != null && Math.abs(totalSeconds - intent.seconds) > 1) {
    return { blocked: "EXACT_OUTPUT_UNAVAILABLE" } as const;
  }
  if (intent.exclusions.includes("speech") && plan.shots.some((shot) => shot.speech || shot.speechTurns?.length || shot.lipsync) ||
      intent.exclusions.includes("characters") && plan.shots.some((shot) => shot.characters.length) ||
      intent.exclusions.includes("subtitles") && plan.shots.some((shot) => shot.speech || shot.subtitle)) {
    return { blocked: "EXACT_OUTPUT_UNAVAILABLE" } as const;
  }
  const sfx = plan.sfxCues?.length ?? 0;
  const music = liveProductionWantsNewMusic(messages);
  if (intent.exclusions.includes("music") && music || intent.exclusions.includes("sound_effects") && sfx) {
    return { blocked: "EXACT_OUTPUT_UNAVAILABLE" } as const;
  }
  const quote = quoteLiveCustomerProduction(plan.shots, {
    sfx: plan.shots.some((shot) => shot.id.startsWith("affiliate-")) ? Math.min(1, sfx) : sfx,
    music,
  });
  if (!plan.catalogPriced || !quote.priced) return { blocked: "PRICE_REQUIRED" } as const;
  return { quote, plan } as const;
}

export function chatExecutionUnavailable(code: string, en: boolean): string {
  switch (code) {
    case "MOTION_PHOTO_REQUIRED":
    case "MEDIA_TOO_LARGE":
    case "MEDIA_UNAVAILABLE":
      return en ? "Choose an available private JPG, PNG or WebP under 10 MB from your library."
        : "Kies een beschikbare privéfoto uit je bibliotheek: JPG, PNG of WebP, kleiner dan 10 MB.";
    case "SOURCE_HANDOFF_UNAVAILABLE":
      return en ? "Studio cannot yet order this exact preset or source-based production from this conversation. Your files stay attached and private."
        : "Studio kan deze preset of productie met bronbestanden nog niet in deze vorm bestellen vanuit het gesprek. Je bestanden blijven privé en gekoppeld.";
    case "EXACT_OUTPUT_UNAVAILABLE":
      return en ? "The current renderer cannot guarantee the requested duration, format or exclusions. This proposal cannot be ordered."
        : "De huidige uitvoerder kan de gevraagde duur, het formaat of de uitsluitingen niet garanderen. Dit voorstel kan niet besteld worden.";
    case "DELIVERABLE_UNAVAILABLE":
      return en ? "This deliverable can be planned here, but the connected checkout cannot run it from chat."
        : "Studio kan dit eindproduct hier plannen, maar de bestaande bestelroute kan het niet uitvoeren vanuit de chat.";
    case "PAID_VIDEO_UNAVAILABLE":
      return en ? "Paid video generation is not active on the render worker. No production can be ordered here."
        : "Betaalde videogeneratie is niet actief op de renderworker. Je kunt hier nu geen productie bestellen.";
    case "PRICE_REQUIRED":
      return en ? "The selected steps do not have a verified checkout price."
        : "De gekozen stappen hebben nog geen geverifieerde afrekenprijs.";
    default:
      return en ? "Studio could not verify the render worker. Nothing can be ordered."
        : "Studio kon de renderworker niet verifiëren. Er kan niets besteld worden.";
  }
}
