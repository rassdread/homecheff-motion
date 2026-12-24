/**
 * Inline director cards for the Studio chat.
 * Cards never spend HC. Accept, adjust and reject stay inside the conversation.
 */

import type { ChatPriceInsight } from "@/lib/studio-chat-price-insight";
import type { ChatDirectorTurn } from "@/lib/studio-chat-director";
import type { CustomerProposal } from "@/lib/studio-2-customer-proposal";
import { planCharacterStyleConversion, type CharacterStyleConversionPlan } from "@/lib/studio-character-style-conversion";
import { buildDirectorQcSignals, type DirectorQcSignal } from "@/lib/studio-director-qc";

export type DirectorCardKind =
  | "story"
  | "style"
  | "characters"
  | "voices"
  | "storyboard"
  | "scenes"
  | "duration"
  | "format"
  | "presets"
  | "hc"
  | "reuse"
  | "conversion"
  | "qc";

export type DirectorCard = {
  id: string;
  kind: DirectorCardKind;
  title: string;
  body: string;
  acceptLabel: string;
  adjustLabel: string;
  rejectLabel: string;
};

export type DirectorConversation = {
  summary: string;
  followUpQuestion: string | null;
  cards: DirectorCard[];
  conversion: CharacterStyleConversionPlan;
  qc: DirectorQcSignal[];
  reused: string[];
  regenerate: string[];
  approvalRequired: true;
  chatMessageSpendsHc: false;
  paidChatLive: false;
};

function card(kind: DirectorCardKind, title: string, body: string): DirectorCard {
  return {
    id: kind,
    kind,
    title,
    body,
    acceptLabel: "Akkoord",
    adjustLabel: "Aanpassen",
    rejectLabel: "Afwijzen",
  };
}

export function buildDirectorConversation(input: {
  proposal: CustomerProposal;
  insight: ChatPriceInsight;
  director: ChatDirectorTurn;
  availableHc?: number | null;
  memoryNames?: string[];
  allowProtectedVariant?: boolean;
}): DirectorConversation {
  const proposal = input.proposal;
  const conversion = planCharacterStyleConversion({
    message: proposal.requestText,
    characterName: proposal.referencesReceived.find((item) => item.kind === "character")?.name ?? null,
    allowProtectedVariant: input.allowProtectedVariant === true || process.env.STUDIO_CERTIFICATION_573B === "1",
  });
  const reused = proposal.costs.filter((line) => line.status === "reuse" || line.status === "local").map((line) => line.action);
  const regenerate = proposal.costs.filter((line) => line.status === "priced" || line.status === "unpriced").map((line) => line.action);
  const characters = proposal.referencesReceived
    .filter((item) => item.kind === "character")
    .map((item) => item.name || item.id)
    .filter((name, index, all) => name && all.indexOf(name) === index);
  const cards: DirectorCard[] = [
    card("story", "Verhaal", proposal.summary),
    card("style", "Stijl", proposal.style[0] ?? "De stijl volgt de opdracht."),
    card("characters", "Personages", characters.length ? characters.join(", ") : "Nog geen personage gekozen."),
    card("voices", "Stemmen", `${input.insight.voicesNeeded} stemregel${input.insight.voicesNeeded === 1 ? "" : "s"} in dit plan.`),
    card("storyboard", "Storyboard", proposal.shots.length ? `${proposal.shots.length} shots voorbereid.` : "Het storyboard volgt de scènes."),
    card("scenes", "Scènes", `${input.insight.sceneCount} scènes.`),
    card("duration", "Duur", proposal.seconds != null ? `${proposal.seconds} seconden.` : "Duur volgt de opdracht."),
    card("format", "Beeld", `${proposal.aspect ?? "beeldverhouding volgt"} · ${input.insight.resolution ?? "resolutie volgt"}`),
    card("hc", "HC", proposal.totalKnown
      ? `${proposal.totalHc} HC nodig. Saldo ${input.availableHc ?? "onbekend"}.`
      : "Het totaal wacht tot elk noodzakelijk onderdeel een live prijs heeft."),
  ];
  if (reused.length > 0) {
    cards.push(card("reuse", "Hergebruik", "Bestaande masters en lokale wijzigingen blijven 0 HC."));
  }
  if (conversion.requested) {
    cards.push(card(
      "conversion",
      "Stijlvariant",
      conversion.protectedCharacter
        ? conversion.blockedReason ?? "Beschermd personage."
        : `${conversion.characterName ?? "Personage"} blijft herkenbaar. Nieuwe variant ${conversion.priced ? `${conversion.hc} HC` : "nog zonder live prijs"}.`,
    ));
  }
  const qc = buildDirectorQcSignals(proposal);
  if (qc.length > 0) {
    cards.push(card("qc", "Kwaliteit", `${qc.filter((item) => item.kind === "measured").length} vastgestelde controles, ${qc.filter((item) => item.kind !== "measured").length} vermoedens of handmatige controles.`));
  }
  return {
    summary: input.director.summaryNl || proposal.summary,
    followUpQuestion: input.director.followUpQuestion,
    cards,
    conversion,
    qc,
    reused,
    regenerate,
    approvalRequired: true,
    chatMessageSpendsHc: false,
    paidChatLive: false,
  };
}
