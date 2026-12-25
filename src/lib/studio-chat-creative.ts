/**
 * Creative chat proposals.
 * Live model calls stay behind the existing customer LLM gate.
 * Development tests use stored simulated responses. No paid chat request starts here.
 */

import { customerLlmAllowedFor, quoteInterpretationUsd, selectInterpretationModel } from "@/lib/studio-2-customer-ai";
import {
  applyCreativeProposal,
  compactChatContext,
  draftFromConversation,
  type ChatProductionDraft,
  type CreativeModelProposal,
} from "@/lib/studio-chat-production-draft";

export const SIMULATED_CREATIVE_RESPONSES: Record<string, CreativeModelProposal> = {
  bakkerij: {
    summary: "Een bakkerijvideo waarin een klant om één broodje vraagt en de bakker trots de hele oven laat zien.",
    business: "bakkerij",
    audience: "buurtklanten",
    goal: "meer verse bestellingen",
    humor: "De klant wilde één broodje, de bakker hoort een compliment voor de hele oven.",
    location: "bakkerij",
    music: "licht en warm",
    characters: ["Klant", "Bakker"],
    voices: ["Klant", "Bakker"],
    templateId: "business-location",
    missing: ["Foto van de bakkerij", "Bedrijfsnaam"],
    proposals: [
      { id: "b1", title: "Eén broodje", summary: "De klant vraagt om één broodje." },
      { id: "b2", title: "De oven", summary: "De bakker laat de hele oven zien." },
    ],
    scenes: [
      { id: "s1", action: "Klant komt binnen bij de bakkerij.", speaker: "Klant", line: "Doe maar één broodje." },
      { id: "s2", action: "De bakker opent trots de oven.", speaker: "Bakker", line: "Dan moet je eerst de oven zien." },
    ],
  },
  kapsalon: {
    summary: "Een kapsalonvideo waarin de klant een precieze wens heeft en de kapper die letterlijk uitvoert.",
    business: "kapsalon",
    audience: "vaste klanten",
    goal: "meer boekingen",
    humor: "Een precieze knipwens wordt te letterlijk genomen.",
    location: "kapsalon",
    music: "luchtige comedy",
    characters: ["Klant", "Kapper"],
    voices: ["Klant", "Kapper"],
    templateId: "business-location",
    missing: ["Foto van de salon", "Bedrijfsnaam"],
    proposals: [
      { id: "k1", title: "Letterlijk", summary: "De kapper neemt de wens te letterlijk." },
      { id: "k2", title: "Spiegel", summary: "De spiegel verraadt het resultaat." },
    ],
    scenes: [
      { id: "s1", action: "Klant legt de wens uit.", speaker: "Klant", line: "Alleen de puntjes." },
      { id: "s2", action: "De kapper knikt en pakt de schaar.", speaker: "Kapper", line: "Puntjes. Helder." },
    ],
  },
  restaurant: {
    summary: "Een restaurantvideo waarin de ober de specialiteit aanprijst en de kok vanuit de keuken de eer opeist.",
    business: "restaurant",
    location: "restaurant",
    characters: ["Gast", "Ober", "Kok"],
    voices: ["Gast", "Ober"],
    templateId: "business-location",
    scenes: [{ id: "s1", action: "Gast vraagt naar de specialiteit.", speaker: "Gast", line: "Wat is vandaag de moeite?" }],
  },
  autogarage: {
    summary: "Een garagevideo waarin een klein lampje uitgroeit tot een complete inspectie met een droge monteur.",
    business: "autogarage",
    location: "garage",
    characters: ["Klant", "Monteur"],
    voices: ["Klant", "Monteur"],
    templateId: "business-location",
    scenes: [{ id: "s1", action: "Klant wijst naar een lampje.", speaker: "Klant", line: "Hij doet een beetje raar." }],
  },
  bloemist: {
    summary: "Een bloemistvideo waarin een boeket voor 'iets kleins' steeds groter wordt.",
    business: "bloemist",
    location: "bloemenwinkel",
    characters: ["Klant", "Bloemist"],
    voices: ["Klant", "Bloemist"],
    templateId: "business-location",
    scenes: [{ id: "s1", action: "Klant vraagt iets kleins.", speaker: "Klant", line: "Gewoon een klein bosje." }],
  },
  kinderfeestje: {
    summary: "Een kinderfeestvideo waarin de gastheer de taart bewaakt en de kinderen een slimmer plan hebben.",
    business: null,
    goal: "een vrolijk kinderfeest",
    location: "thuis",
    characters: ["Gastheer", "Kind"],
    voices: ["Gastheer", "Kind"],
    templateId: "business-product-ad",
    scenes: [{ id: "s1", action: "De taart staat klaar.", speaker: "Kind", line: "Is hij al aangesneden?" }],
  },
  verjaardag: {
    summary: "Een verjaardagsvideo waarin de jarige de kaarsjes telt en de gasten steeds opnieuw beginnen.",
    goal: "een persoonlijke verjaardagsgroet",
    characters: ["Jarige", "Gast"],
    voices: ["Jarige", "Gast"],
    templateId: "business-product-ad",
    scenes: [{ id: "s1", action: "De taart komt binnen.", speaker: "Gast", line: "Eerst tellen." }],
  },
  sportvereniging: {
    summary: "Een clubvideo waarin de trainer om één extra ronde vraagt en het team dat sportief letterlijk neemt.",
    business: "sportvereniging",
    location: "clubhuis",
    characters: ["Trainer", "Speler"],
    voices: ["Trainer", "Speler"],
    templateId: "business-location",
    scenes: [{ id: "s1", action: "Training eindigt.", speaker: "Trainer", line: "Nog één rondje." }],
  },
  bruiloft: {
    summary: "Een bruiloftsvideo waarin de ceremoniemeester de planning bewaakt en de fotograaf steeds één extra pose vraagt.",
    goal: "een warme trouwfilm",
    characters: ["Ceremoniemeester", "Fotograaf"],
    voices: ["Ceremoniemeester"],
    templateId: "business-product-ad",
    scenes: [{ id: "s1", action: "De groep gaat klaarstaan.", speaker: "Fotograaf", line: "Nog één, beloofd." }],
  },
  productcommercial: {
    summary: "Een productcommercial waarin het product het probleem oplost zonder overdreven claims.",
    goal: "het product verkopen",
    characters: ["Klant"],
    voices: ["Klant"],
    templateId: "business-product-ad",
    scenes: [{ id: "s1", action: "Het product staat centraal.", speaker: "Klant", line: "Dit gebruik ik elke dag." }],
  },
  persoonlijkeanimatie: {
    summary: "Een persoonlijke animatiefilm waarin de hoofdpersoon een klein dagelijks moment groots beleeft.",
    goal: "een persoonlijk cadeau",
    characters: ["Hoofdpersoon"],
    voices: ["Hoofdpersoon"],
    templateId: "business-product-ad",
    scenes: [{ id: "s1", action: "De hoofdpersoon begint de dag.", speaker: "Hoofdpersoon", line: "Vandaag wordt anders." }],
  },
  eigenlocatie: {
    summary: "Een video op de eigen bedrijfslocatie, met de echte gevel en een korte uitnodiging.",
    location: "eigen bedrijfslocatie",
    templateId: "business-location",
    characters: ["Ondernemer"],
    voices: ["Ondernemer"],
    scenes: [{ id: "s1", action: "De ondernemer staat voor de eigen zaak.", speaker: "Ondernemer", line: "Kom gerust binnen." }],
  },
};

export function simulatedProposalFor(message: string): CreativeModelProposal | null {
  const text = message.toLocaleLowerCase("nl");
  if (/bakker/.test(text)) return SIMULATED_CREATIVE_RESPONSES.bakkerij!;
  if (/kapsalon|kapper/.test(text)) return SIMULATED_CREATIVE_RESPONSES.kapsalon!;
  if (/restaurant/.test(text)) return SIMULATED_CREATIVE_RESPONSES.restaurant!;
  if (/garage|auto/.test(text)) return SIMULATED_CREATIVE_RESPONSES.autogarage!;
  if (/bloem/.test(text)) return SIMULATED_CREATIVE_RESPONSES.bloemist!;
  if (/kinderfeest/.test(text)) return SIMULATED_CREATIVE_RESPONSES.kinderfeestje!;
  if (/verjaardag/.test(text)) return SIMULATED_CREATIVE_RESPONSES.verjaardag!;
  if (/sportvereniging|voetbalclub|clubhuis/.test(text)) return SIMULATED_CREATIVE_RESPONSES.sportvereniging!;
  if (/bruiloft|trouw/.test(text)) return SIMULATED_CREATIVE_RESPONSES.bruiloft!;
  if (/productcommercial|productreclame/.test(text)) return SIMULATED_CREATIVE_RESPONSES.productcommercial!;
  if (/animatiefilm|persoonlijke animatie/.test(text)) return SIMULATED_CREATIVE_RESPONSES.persoonlijkeanimatie!;
  if (/eigen (winkel|zaak|locatie|bedrijfslocatie)/.test(text)) return SIMULATED_CREATIVE_RESPONSES.eigenlocatie!;
  return null;
}

export function draftFromSimulatedConversation(messages: string[], previous?: ChatProductionDraft | null): ChatProductionDraft {
  const first = messages.find((message) => simulatedProposalFor(message)) ?? messages[0] ?? "";
  const proposal = simulatedProposalFor(first);
  const draft = draftFromConversation(messages, previous, proposal);
  return proposal ? applyCreativeProposal(draft, proposal, "simulation") : draft;
}

export function parseCreativeModelProposal(raw: unknown): CreativeModelProposal | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  const summary = typeof value.summary === "string" ? value.summary.trim() : "";
  if (!summary) return null;
  const scenes = Array.isArray(value.scenes)
    ? value.scenes.flatMap((item, index) => {
      if (!item || typeof item !== "object") return [];
      const scene = item as Record<string, unknown>;
      const action = typeof scene.action === "string" ? scene.action : typeof scene.text === "string" ? scene.text : "";
      if (!action) return [];
      return [{
        id: typeof scene.id === "string" ? scene.id : `s${index + 1}`,
        action,
        speaker: typeof scene.speaker === "string" ? scene.speaker : null,
        line: typeof scene.line === "string" ? scene.line : typeof scene.text === "string" ? scene.text : null,
      }];
    })
    : [];
  const proposals = Array.isArray(value.proposals)
    ? value.proposals.flatMap((item, index) => {
      if (!item || typeof item !== "object") return [];
      const proposal = item as Record<string, unknown>;
      const title = typeof proposal.title === "string" ? proposal.title : "";
      const text = typeof proposal.summary === "string" ? proposal.summary : "";
      if (!title && !text) return [];
      return [{ id: typeof proposal.id === "string" ? proposal.id : `p${index + 1}`, title: title || text, summary: text || title }];
    })
    : [];
  return {
    summary,
    business: typeof value.business === "string" ? value.business : null,
    audience: typeof value.audience === "string" ? value.audience : null,
    goal: typeof value.goal === "string" ? value.goal : null,
    humor: typeof value.humor === "string" ? value.humor : null,
    location: typeof value.location === "string" ? value.location : null,
    music: typeof value.music === "string" ? value.music : null,
    characters: Array.isArray(value.characters) ? value.characters.filter((item): item is string => typeof item === "string") : undefined,
    voices: Array.isArray(value.voices) ? value.voices.filter((item): item is string => typeof item === "string") : undefined,
    missing: Array.isArray(value.missing) ? value.missing.filter((item): item is string => typeof item === "string") : undefined,
    templateId: typeof value.templateId === "string" ? value.templateId : undefined,
    scenes,
    proposals,
    followUpQuestion: typeof value.followUpQuestion === "string" ? value.followUpQuestion : null,
  };
}

export function liveCreativeChatAllowed(email?: string | null): boolean {
  return customerLlmAllowedFor(email);
}

export function estimateChatConversationCost(input: {
  turns: number;
  inputTokensPerTurn?: number;
  outputTokensPerTurn?: number;
  summaryTokens?: number;
  imageInterpretations?: number;
}): {
  model: string;
  perMessageUsd: number;
  conversationUsd: number;
  usd10: number;
  usd25: number;
  usd50: number;
  summaryUsd: number;
  imageUsd: number;
  contextUsd: number;
} {
  const model = selectInterpretationModel("creative");
  const inputTokens = input.inputTokensPerTurn ?? 900;
  const outputTokens = input.outputTokensPerTurn ?? 350;
  const perMessageUsd = quoteInterpretationUsd(model.id, inputTokens, outputTokens, 0);
  const summaryUsd = quoteInterpretationUsd(model.id, input.summaryTokens ?? 600, 180, 0);
  const imageUsd = (input.imageInterpretations ?? 0) * 0.02;
  const contextUsd = quoteInterpretationUsd(model.id, 400, 80, 0);
  return {
    model: model.id,
    perMessageUsd,
    conversationUsd: Math.round((perMessageUsd * input.turns + summaryUsd) * 1_000_000) / 1_000_000,
    usd10: Math.round(perMessageUsd * 10 * 1_000_000) / 1_000_000,
    usd25: Math.round(perMessageUsd * 25 * 1_000_000) / 1_000_000,
    usd50: Math.round(perMessageUsd * 50 * 1_000_000) / 1_000_000,
    summaryUsd,
    imageUsd,
    contextUsd,
  };
}

export function creativeSystemPrompt(): string {
  return [
    "Je bent de creatieve studiogesprekspartner van HomeCheff.",
    "Begrijp de klantwens, vat kort samen, vraag ontbrekende informatie en doe concrete voorstellen.",
    "Schrijf zelf verhaal, humor, scènes, personages, locatie, muziek en timing.",
    "Gebruik geen vast voorbeeldverhaal en geen standaardbranchegrap.",
    "Neem geen HomeCheff-personages, kerstplant of oude bedrijfsnamen over tenzij de klant die zelf noemt.",
    "Als de klant CHEFF, RASTA of DESIGNER noemt, gebruik die officiële personages.",
    "Onderscheid de canonieke mascotte van een gekozen visuele variant zoals CHEFF Realistisch.",
    "Een parent-personage mag identiteit en kledinglocks leveren, maar vervangt de gekozen variant niet.",
    "Een bewuste transformatie van mascotte naar realistisch is toegestaan. Daarna blijft dezelfde realistische variant.",
    "Een echte ondernemer blijft realistisch als de klant dat vraagt. Mascottes mogen cartoon blijven.",
    "Onthoud eerdere keuzes uit de samenvatting en de recente berichten. Herhaal geen vraag die al beantwoord is.",
    "Stel gerichte creatieve vervolgvragen. Noem beschikbare en ontbrekende media als die in de context staan.",
    "Antwoord met JSON: summary, business, audience, goal, humor, location, music, characters, voices, missing, templateId, scenes, proposals, followUpQuestion.",
    "summary is het natuurlijke gesprekantwoord aan de klant, in het Nederlands, maximaal 80 woorden.",
    "Houd scenes kort. Zet prijsfeiten in summary, niet in lange scèneteksten.",
    "Start geen productie en verzin geen catalogusprijs. Kosten komen alleen uit de meegegeven prijscontext.",
    "Vraag de klant niet om een tariefkaart. Gebruik alleen de meegegeven prijscontext.",
  ].join(" ");
}

export function creativeUserPrompt(messages: string[], draft?: ChatProductionDraft | null): string {
  const context = compactChatContext(messages, draft);
  return [
    context.summary ? `Samenvatting: ${context.summary}` : "",
    draft ? `Huidig concept: ${JSON.stringify({ business: draft.business, location: draft.location, scenes: draft.scenes, chosenProposalId: draft.chosenProposalId })}` : "",
    context.omitted ? `${context.omitted} oudere berichten zijn samengevat.` : "",
    context.recent.join("\n"),
  ].filter(Boolean).join("\n");
}
