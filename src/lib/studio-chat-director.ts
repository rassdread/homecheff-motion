/**
 * Studio chat as the central creative control.
 * Accepting a proposal, preparing a project, confirming costs and starting paid production stay separate.
 * "Zet klaar" is never permission for paid generation.
 */

import { parseCustomerClothingInstruction } from "@/lib/studio-live-clothing";
import { parseFlashbackInstruction } from "@/lib/studio-live-flashback";
import { classifyMusicAdjustment, classifyMusicIntent } from "@/lib/studio-music-intent";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import { requestsElectronicMusic, requestsMusicRemoval } from "@/lib/studio-music-request";

export type ChatDirectorIntent =
  | "new_idea"
  | "clothing"
  | "flashback"
  | "music_volume"
  | "music_choice"
  | "music_adjust"
  | "text"
  | "logo_end_only"
  | "reuse_characters"
  | "reuse_voice"
  | "style_conversion"
  | "scene_scope"
  | "scene_tone"
  | "subtitles"
  | "logo"
  | "language_version"
  | "sequel"
  | "accept_prepare"
  | "confirm_costs"
  | "start_paid"
  | "ask_cost"
  | "ask_status"
  | "other";

export type ChatDirectorTurn = {
  intent: ChatDirectorIntent;
  summaryNl: string;
  followUpQuestion: string | null;
  choices: string[];
  changesPicture: boolean;
  changesVoice: boolean;
  changesMusicOnly: boolean;
  paidGenerationAllowed: false | true;
  prepareTemplate: boolean;
};

function folded(message: string): string {
  return message.toLocaleLowerCase("nl");
}

export function classifyChatDirectorIntent(message: string, earlier?: string[]): ChatDirectorIntent {
  const text = folded(message);
  if (/akkoord,? zet klaar|zet klaar/.test(text)) return "accept_prepare";
  if (/bevestig.*(kosten|prijs)|kosten bevestig/.test(text)) return "confirm_costs";
  if (/start nog geen|geen productie|niet starten|nog niet starten|start geen/.test(text)) {
    /* A refused start is not permission to generate. */
  } else if (/start.*(productie|animatie)|maak de video nu|start de video/.test(text)) return "start_paid";
  if (/maximaal\s+\d+\s+seconden|maak de video maximaal/.test(text)) return "other";
  if (/andere (outfit|kleding)|geen werkkleding|geen logo|zelfde kleding|kerstbezoek/.test(text)) return "clothing";
  if (parseFlashbackInstruction(message)) return "flashback";
  if (/muziek.{0,24}(zachter|harder)|(zachter|harder).{0,24}muziek|zachter praten|zachter tijdens het praten|zachter tijdens spraak/.test(text)) return "music_volume";
  if (classifyMusicAdjustment(message) !== "none" && classifyMusicAdjustment(message) !== "replace") return "music_adjust";
  if (classifyMusicIntent(message) || /kerstreggae|caribische reggae|drie voorbeelden|andere muziekstijl|laat me drie|muziek vrolijker|opgeslagen/.test(text)) return "music_choice";
  if (/logo alleen op het einde|logo alleen aan het eind/.test(text)) return "logo_end_only";
  if (/vervolg op|nieuwe aflevering|volgende aflevering/.test(text)) return "sequel";
  const creatingFilm = /\b(maak|maken|make|create|wil)\b/.test(text) && /(video|film|commercial|reclame|aflevering|episode)/.test(text);
  if (creatingFilm) return "new_idea";
  if (/zelfde personages als vorige keer|dezelfde personages|bestaande personages/.test(text)) return "reuse_characters";
  if (/zelfde stem|dezelfde stem|stem als in (mijn |de )?vorige/.test(text)) return "reuse_voice";
  if (/realistische versie|fotorealistische versie|fotorealistische variant|realistische variant|maak.*(mens|realistisch).*personage|animatieversie|cartoonversie|3d-versie/.test(text)) return "style_conversion";
  if (/alleen scène\s*\d+|verander alleen scène|alleen scene\s*\d+/.test(text)) return "scene_scope";
  if (/scène grappiger|scene grappiger|maak de scène/.test(text)) return "scene_tone";
  const creating = /\b(maak|make|create)\b/.test(text) && /(video|film|commercial|reclame|aflevering|episode)/.test(text);
  if (!creating && /ondertitel/.test(text)) return "subtitles";
  if (!creating && /logo toe|voeg mijn logo|mijn logo/.test(text)) return "logo";
  if (!creating && /andere taalversie|taalversie|vertaal/.test(text)) return "language_version";
  if (/grappiger|eigen winkel/.test(text)) return "other";
  if (/wat kost|hoeveel hc|prijs|begroting|kosten/.test(text)) return "ask_cost";
  if (/status|waarom.*(gestopt|mislukt)|wat is er mis|productiestatus/.test(text)) return "ask_status";
  if (text.trim().length > 12) {
    const continuing = (earlier ?? []).some((line) => line.trim().length > 0);
    return continuing ? "other" : "new_idea";
  }
  return "other";
}

function conversationText(message: string, earlier?: string[]): string {
  return folded([...(earlier ?? []), message].join("\n"));
}

function styleAlreadyKnown(text: string, knownStyle?: string | null): boolean {
  if (knownStyle?.trim()) return true;
  return /realistisch|fotorealist|animatie|cartoon|\b3d\b/.test(text);
}

export function planChatDirectorTurn(input: {
  message: string;
  knownBusiness?: string | null;
  knownSelfAppearance?: boolean;
  earlier?: string[];
  knownStyle?: string | null;
}): ChatDirectorTurn {
  const intent = classifyChatDirectorIntent(input.message, input.earlier);
  const clothing = parseCustomerClothingInstruction(input.message);
  const known = conversationText(input.message, input.earlier);
  const production = readCustomerIntent([...(input.earlier ?? []), input.message].join("\n"));
  const musicRemoved = requestsMusicRemoval(input.message);
  const directPlan = musicRemoved || ((intent === "new_idea" || intent === "music_choice" || intent === "other" || intent === "subtitles")
    && (production.perfumeCommercial || (production.keepExistingPicture && production.parts.includes("voice_over")) || requestsElectronicMusic(input.message)));
  if (directPlan) {
    return {
      intent,
      summaryNl: musicRemoved ? "Ik haal alleen de muziek uit het voorstel. De andere keuzes blijven staan."
        : production.keepExistingPicture ? "Ik behoud de beeldmontage en plan de gevraagde ondertiteling en audiolagen apart."
        : production.perfumeCommercial ? "Ik werk de parfumcommercial uit op basis van je volledige briefing."
        : "Ik volg je voorkeur voor passende elektronische muziek.",
      followUpQuestion: null,
      choices: [],
      changesPicture: false,
      changesVoice: !musicRemoved && production.keepExistingPicture && production.parts.includes("voice_over"),
      changesMusicOnly: musicRemoved && !readCustomerIntent(input.message).parts.some((part) => part === "subtitles" || part === "voice_over"),
      paidGenerationAllowed: false,
      prepareTemplate: false,
    };
  }
  if (intent === "new_idea") {
    const business = input.knownBusiness
      || (/restaurant/.test(known) ? "je restaurant" : null)
      || (/kraam|winkel|bedrijf/.test(known) ? "je bedrijf" : null);
    const self = input.knownSelfAppearance || /zelf voorkom|ik zelf/.test(known);
    const photoAsk = /vijf foto|5 foto|eigen foto|vanuit een foto|van deze foto/.test(known);
    const musicAsk = /muziek|reggae|kerst/.test(folded(input.message));
    const styleKnown = styleAlreadyKnown(known, input.knownStyle);
    return {
      intent,
      summaryNl: business
        ? `Je wilt een video voor ${business}${self ? ", waarin jij zelf de hoofdrol speelt" : ""}.`
        : "Je wilt een nieuwe video. Ik vat het plan kort samen.",
      followUpQuestion: photoAsk
        ? "Kun je de foto’s hier uploaden? Daarna toon ik de samenvatting en de kosten voordat er iets betaalds start."
        : musicAsk
        ? "Wil je dat de muziek rustig, extra tropisch of juist grappig en energiek klinkt?"
        : styleKnown
        ? null
        : "Wil je een realistische video of een animatie?",
      choices: musicAsk
        ? ["Rustige kerstreggae", "Tropische Caribbean Christmas", "Grappige kerstreggae", "Andere muziekstijl", "Eigen muziek toevoegen", "Bestaande muziek gebruiken", "Nieuwe muziek laten maken", "Zonder muziek"]
        : styleKnown
        ? []
        : ["Realistisch", "Animatie"],
      changesPicture: false,
      changesVoice: false,
      changesMusicOnly: false,
      paidGenerationAllowed: false,
      prepareTemplate: false,
    };
  }
  if (intent === "ask_cost") {
    return {
      intent,
      summaryNl: "Ik toon de verwachte HC-kosten van het huidige voorstel. Er start geen betaalde productie.",
      followUpQuestion: "Wil je het voorstel aanpassen voordat je de kosten bevestigt?",
      choices: ["Voorstel aanpassen", "Kosten bekijken"],
      changesPicture: false,
      changesVoice: false,
      changesMusicOnly: false,
      paidGenerationAllowed: false,
      prepareTemplate: false,
    };
  }
  if (intent === "ask_status") {
    return {
      intent,
      summaryNl: "Ik leg de huidige productiestatus en een eventuele stopreden uit. Een onvolledige productie wordt geen eindfilm.",
      followUpQuestion: "Wil je de afgekeurde scène bekijken of het voorstel wijzigen?",
      choices: ["Scène bekijken", "Voorstel wijzigen"],
      changesPicture: false,
      changesVoice: false,
      changesMusicOnly: false,
      paidGenerationAllowed: false,
      prepareTemplate: false,
    };
  }
  if (intent === "clothing") {
    return {
      intent,
      summaryNl: clothing.visitLeisure
        ? "Ik pas alleen de kleding aan bij de gelegenheid. Andere onderdelen blijven staan."
        : "Ik pas alleen de kleding aan. Beeld, stem en muziek blijven verder gelijk tot jij meer vraagt.",
      followUpQuestion: "Wil je de nieuwe kleding eerst bekijken?",
      choices: ["Kleding bekijken", "Zo laten"],
      changesPicture: true,
      changesVoice: false,
      changesMusicOnly: false,
      paidGenerationAllowed: false,
      prepareTemplate: false,
    };
  }
  if (intent === "flashback") {
    return {
      intent,
      summaryNl: "Ik voeg een terugblik toe. Kleding en de belangrijke voorwerpen blijven gelijk.",
      followUpQuestion: null,
      choices: [],
      changesPicture: true,
      changesVoice: false,
      changesMusicOnly: false,
      paidGenerationAllowed: false,
      prepareTemplate: false,
    };
  }
  if (intent === "music_volume" || intent === "music_adjust") {
    return {
      intent,
      summaryNl: "Ik pas alleen het geluid aan. Volume, ducking, fade en timing blijven lokaal. Er start geen nieuwe muziekgeneratie.",
      followUpQuestion: null,
      choices: [],
      changesPicture: false,
      changesVoice: false,
      changesMusicOnly: true,
      paidGenerationAllowed: false,
      prepareTemplate: false,
    };
  }
  if (intent === "music_choice") {
    return {
      intent,
      summaryNl: "Ik stel een vrolijke kerstreggae voor met warme bas, Caribische gitaar en herkenbare kerstbelletjes.",
      followUpQuestion: "Wil je dat de muziek rustig, extra tropisch of juist grappig en energiek klinkt?",
      choices: [
        "Rustige kerstreggae",
        "Tropische Caribbean Christmas",
        "Grappige kerstreggae",
        "Andere muziekstijl",
        "Eigen muziek toevoegen",
        "Bestaande muziek gebruiken",
        "Nieuwe muziek laten maken",
        "Zonder muziek",
      ],
      changesPicture: false,
      changesVoice: false,
      changesMusicOnly: true,
      paidGenerationAllowed: false,
      prepareTemplate: false,
    };
  }
  if (intent === "accept_prepare") {
    return {
      intent,
      summaryNl: "Ik zet het goedgekeurde voorstel klaar in de template. Ontbrekende uploads blijven zichtbaar.",
      followUpQuestion: "Zijn alle verplichte foto’s en gegevens aanwezig?",
      choices: ["Uploads controleren", "Later verdergaan"],
      changesPicture: false,
      changesVoice: false,
      changesMusicOnly: false,
      paidGenerationAllowed: false,
      prepareTemplate: true,
    };
  }
  if (intent === "confirm_costs") {
    return {
      intent,
      summaryNl: "Kosten bevestigen is nog geen start van betaalde productie.",
      followUpQuestion: "Wil je daarna de betaalde productie starten?",
      choices: ["Nog niet starten", "Productie starten"],
      changesPicture: false,
      changesVoice: false,
      changesMusicOnly: false,
      paidGenerationAllowed: false,
      prepareTemplate: false,
    };
  }
  if (intent === "reuse_characters" || intent === "reuse_voice" || intent === "sequel") {
    return {
      intent,
      summaryNl: intent === "reuse_voice"
        ? "Ik gebruik dezelfde stem als in de vorige aflevering. Er wordt geen nieuwe stem gemaakt."
        : "Ik hergebruik de bestaande personages en instellingen. Die worden niet opnieuw aangemaakt.",
      followUpQuestion: null,
      choices: [],
      changesPicture: false,
      changesVoice: false,
      changesMusicOnly: false,
      paidGenerationAllowed: false,
      prepareTemplate: false,
    };
  }
  if (intent === "style_conversion") {
    const named = /cheff|designer|rasta|dit personage|personage/.test(folded(input.message));
    const styleKnown = /realistisch|fotorealist|animatie|cartoon|\b3d\b/.test(folded(input.message));
    return {
      intent,
      summaryNl: "Ik bereid een stijlvariant van hetzelfde personage voor. De oorspronkelijke versie blijft staan.",
      followUpQuestion: named && styleKnown ? null : "Welk personage bedoel je, en moet de nieuwe versie realistisch of juist animatie worden?",
      choices: named && styleKnown ? ["Akkoord", "Aanpassen", "Afwijzen"] : ["Realistische menselijke variant", "Animatievariant", "Zo laten"],
      changesPicture: true,
      changesVoice: false,
      changesMusicOnly: false,
      paidGenerationAllowed: false,
      prepareTemplate: false,
    };
  }
  if (intent === "scene_scope" || intent === "scene_tone") {
    return {
      intent,
      summaryNl: intent === "scene_scope"
        ? "Ik pas alleen de genoemde scène aan. Andere scènes blijven staan."
        : "Ik pas alleen de toon van de genoemde scène aan.",
      followUpQuestion: null,
      choices: [],
      changesPicture: true,
      changesVoice: false,
      changesMusicOnly: false,
      paidGenerationAllowed: false,
      prepareTemplate: false,
    };
  }
  if (intent === "subtitles" || intent === "logo" || intent === "language_version" || intent === "text") {
    return {
      intent,
      summaryNl: intent === "language_version"
        ? "Ik maak een taalversie van de bestaande montage. Beeldmasters blijven hergebruikt."
        : "Ik pas alleen tekst, ondertiteling of logo aan. Dat blijft een lokale montagewijziging.",
      followUpQuestion: null,
      choices: [],
      changesPicture: false,
      changesVoice: false,
      changesMusicOnly: false,
      paidGenerationAllowed: false,
      prepareTemplate: false,
    };
  }
  return {
    intent,
    summaryNl: "Ik pas alleen het genoemde onderdeel aan.",
    followUpQuestion: null,
    choices: [],
    changesPicture: intent === "other" && /winkel|foto/.test(folded(input.message)),
    changesVoice: /rustiger praten/.test(folded(input.message)),
    changesMusicOnly: false,
    paidGenerationAllowed: false,
    prepareTemplate: false,
  };
}

export function zetKlaarIsNotPaidPermission(message: string): boolean {
  return classifyChatDirectorIntent(message) === "accept_prepare";
}
