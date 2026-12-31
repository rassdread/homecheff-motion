import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import { quoteLiveCustomerProduction } from "@/lib/studio-live-customer-quote";
import { planLiveShots } from "@/lib/studio-live-shot-plan";
import { musicWishFromMessages } from "@/lib/studio-music-intent";

/** The current legacy queue can accept a video brief, not arbitrary source or edit layers. */
export function legacyChatExecution(messages: string[], referenceCount = 0, title?: string | null) {
  const intent = readCustomerIntent(messages.join("\n"));
  if (intent.deliverable !== "video" || intent.workflow !== "new_video") return { blocked: "DELIVERABLE_UNAVAILABLE" } as const;
  if (referenceCount || intent.needsExistingMedia || intent.imageToVideo || intent.creativeFocus === "sport") {
    return { blocked: "SOURCE_HANDOFF_UNAVAILABLE" } as const;
  }
  // The legacy exporter adds its own branded finish, and can time-stretch or append
  // material. Don't sell that result when the customer has excluded those changes.
  if (intent.seconds != null || intent.aspect === "16:9" || intent.exclusions.some((item) =>
    item === "cuts" || item === "onscreen_text" || item === "branding" || item === "subtitles")) {
    return { blocked: "EXACT_OUTPUT_UNAVAILABLE" } as const;
  }
  const plan = planLiveShots({ messages, title });
  if (intent.exclusions.includes("speech") && plan.shots.some((shot) => shot.speech || shot.speechTurns?.length || shot.lipsync) ||
      intent.exclusions.includes("characters") && plan.shots.some((shot) => shot.characters.length)) {
    return { blocked: "EXACT_OUTPUT_UNAVAILABLE" } as const;
  }
  const sfx = plan.sfxCues?.length ?? 0;
  const music = musicWishFromMessages(messages) === "GENERATE_NEW_MUSIC";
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
