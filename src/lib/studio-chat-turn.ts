/**
 * Context-sensitive Studio chat turns.
 * Greetings and incomplete requests stay conversational. No provider call.
 */

export type StudioChatTurnKind =
  | "greeting"
  | "general"
  | "price"
  | "new_order"
  | "clarification"
  | "personalization"
  | "follow_up"
  | "confirmation"
  | "ready";

export type StudioChatTurn = {
  kind: StudioChatTurnKind;
  reply: string;
  readyForProposal: boolean;
};

function folded(message: string): string {
  return message.trim().toLocaleLowerCase("nl");
}

function lastLine(messages: string[]): string {
  return messages.at(-1)?.trim() ?? "";
}

export function planStudioChatTurn(input: {
  messages: string[];
  locale?: "nl" | "en";
  presetId?: string | null;
  hasPhoto?: boolean;
}): StudioChatTurn {
  const en = input.locale === "en";
  const messages = input.messages.map((item) => item.trim()).filter(Boolean);
  const latest = lastLine(messages);
  const text = folded(latest);
  const thread = folded(messages.join("\n"));
  const preset = Boolean(input.presetId) || /preset |doelpuntviering|goal celebration/i.test(messages.join("\n"));

  if (!latest) {
    return { kind: "greeting", readyForProposal: false, reply: en ? "Hello! What would you like to make today?" : "Hallo! Wat zou je vandaag willen maken?" };
  }
  if (/^(hey|hallo|hoi|hi|hello|goedemorgen|goedemiddag|goedenavond|yo)\b/.test(text) && text.length < 40) {
    return { kind: "greeting", readyForProposal: false, reply: en ? "Hello! What would you like to make today?" : "Hallo! Wat zou je vandaag willen maken?" };
  }
  if (preset && /personaliseer|personalisatievragen|personalisation questions|personalise/.test(text)) {
    if (!input.hasPhoto) {
      return { kind: "clarification", readyForProposal: false, reply: en ? "Choose one private photo of the person for this preset." : "Kies één privéfoto van de persoon voor deze preset." };
    }
    return {
      kind: "personalization",
      readyForProposal: true,
      reply: en ? "Choose the options for this preset below. Your photo stays attached." : "Kies hieronder de opties voor deze preset. Je foto blijft gekoppeld.",
    };
  }
  const productionBrief = /(commercial|promotievideo|productfoto|voice-over|scène|scene|preset|animatie|ondernemers|webshop)/.test(text) && text.length > 60;
  if (!productionBrief && !/kostenvoorstel|cost proposal/.test(text) && /wat kost|hoeveel hc|hoeveel kost|wat is de prijs|\bprijs\b|\bkosten\b|abonnement|\bcredit/.test(text)) {
    return {
      kind: "price",
      readyForProposal: false,
      reply: en
        ? "Studio shows the exact HC price before anything is ordered. Which video, photo animation or music track do you want priced?"
        : "Studio toont de exacte HC-prijs voordat er iets wordt besteld. Welke video, fotoanimatie of muziektrack wil je laten prijzen?",
    };
  }
  if (/^(bestel|akkoord|bevestig|ja,? bestel|start productie)/.test(text)) {
    return {
      kind: "confirmation",
      readyForProposal: true,
      reply: en ? "I keep this proposal. Confirm the visible HC price to start production." : "Ik houd dit voorstel aan. Bevestig de zichtbare HC-prijs om de productie te starten.",
    };
  }
  if (/^(viering|celebration|actie|action|beweging|kleding|clothing|locatie|venue|omgeving|setting|camera|geluid|sound)\s*:/.test(text)) {
    if (/eigen shirt|own shirt|shirtreferentie/.test(text)) {
      return { kind: "personalization", readyForProposal: Boolean(input.hasPhoto), reply: en ? "Add a photo of your shirt, or choose one from your library." : "Voeg een foto van jouw shirt toe, of kies er een uit je bibliotheek." };
    }
    if (/eigen locatie|own venue|own location|locatiereferentie/.test(text)) {
      return { kind: "personalization", readyForProposal: Boolean(input.hasPhoto), reply: en ? "Add a photo of your location, or choose one from your library." : "Voeg een foto van jouw locatie toe, of kies er een uit je bibliotheek." };
    }
    if (/arabier|arabian|\bsalto\b|\bflip\b|\b360\b|\b180\b|breakdance|dunkviering|\bmoonwalk\b|sprongshot|jump shot|jumpshot|\bdunk\b/.test(text)) {
      return { kind: "personalization", readyForProposal: false, reply: en ? "That trick is not available right now. Choose one of the listed actions. Studio will not silently replace it." : "Die trick is nu niet beschikbaar. Kies een van de getoonde acties. Studio vervangt haar niet stilzwijgend." };
    }
    return {
      kind: "personalization",
      readyForProposal: Boolean(input.hasPhoto) || preset,
      reply: en ? "I saved that choice. You can pick another option or continue to the price." : "Ik heb die keuze bewaard. Je kunt nog een andere optie kiezen of doorgaan naar de prijs.",
    };
  }
  if (/ik wil een commercial|i want a commercial|reclame/.test(text) && !/product|bedrijf|restaurant|winkel/.test(thread)) {
    return { kind: "clarification", readyForProposal: false, reply: en ? "For which product or company?" : "Voor welk product of bedrijf?" };
  }
  if (/^(ik wil een video maken|i want to make a video|ik wil een video|maak een video)\.?$/.test(text)) {
    return { kind: "new_order", readyForProposal: false, reply: en ? "What kind of video do you have in mind?" : "Wat voor video heb je in gedachten?" };
  }
  if (preset && !input.hasPhoto) {
    return { kind: "clarification", readyForProposal: false, reply: en ? "Choose one private photo of the person for this preset." : "Kies één privéfoto van de persoon voor deze preset." };
  }
  if (preset && input.hasPhoto) {
    return { kind: "ready", readyForProposal: true, reply: en ? "I have your photo and the preset choices. Review the summary and price before ordering." : "Ik heb je foto en de presetkeuzes. Bekijk de samenvatting en de prijs voordat je bestelt." };
  }
  if (messages.length === 1 && text.length < 28 && !/(video|film|commercial|foto|muziek|preset|animatie)/.test(text)) {
    return { kind: "general", readyForProposal: false, reply: en ? "Tell me what you want to make, or ask about price and options." : "Vertel wat je wilt maken, of vraag naar prijs en mogelijkheden." };
  }
  if (messages.length > 1 && text.length < 80 && !/(video|film|commercial|foto|muziek|maak|preset)/.test(text)) {
    return { kind: "follow_up", readyForProposal: /(video|film|commercial|fotoanimatie|muziek)/.test(thread), reply: en ? "I added that to the current request. What else should I include?" : "Ik heb dat bij de huidige opdracht gezet. Wat moet er nog bij?" };
  }
  return {
    kind: "ready",
    readyForProposal: true,
    reply: "",
  };
}

export function studioChatFailureCopy(code: string | null | undefined, en: boolean): string {
  if (code === "INSUFFICIENT_HC") return en ? "Insufficient HC. Nothing was charged." : "Onvoldoende HC. Er is niets afgeschreven.";
  if (code === "PRESET_PLATE_UNAVAILABLE") {
    return en
      ? "The scene picture could not be prepared. No HC was charged. You can try again with the same photo."
      : "Het scènebeeld kon niet worden voorbereid. Er is geen HC afgeschreven. Je kunt het opnieuw proberen met dezelfde foto.";
  }
  if (code === "PRESET_SOUNDTRACK_UNAVAILABLE") {
    return en
      ? "The video picture was made, but the ordered sound could not be added. No HC was charged."
      : "Het videobeeld is gemaakt, maar het bestelde geluid kon niet worden toegevoegd. Er is geen HC afgeschreven.";
  }
  if (code === "MOTION_DURATION_SHORT") {
    return en
      ? "The delivered clip was shorter than ordered. No HC was charged. You can order again."
      : "De geleverde clip was korter dan besteld. Er is geen HC afgeschreven. Je kunt opnieuw bestellen.";
  }
  if (code === "MOTION_RESULT_UNREADABLE") {
    return en
      ? "The animation was generated, but Studio could not accept the delivered file. No HC was charged. You can order again."
      : "De animatie is gegenereerd, maar Studio kon het geleverde bestand niet aannemen. Er is geen HC afgeschreven. Je kunt opnieuw bestellen.";
  }
  return en ? "The animation could not be delivered. No HC was charged." : "De animatie kon niet worden geleverd. Er is geen HC afgeschreven.";
}
