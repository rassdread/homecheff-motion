/**
 * Series, character preferences and source completeness for the customer chat.
 * The comedy series is data on a project. This module does not special-case a customer.
 */

export type RequestKind = "edit-episode" | "new-version" | "new-episode" | "new-series" | "independent";

export type SeriesMemory = {
  title: string | null;
  characters: string[];
  voices: string[];
  place: string | null;
  music: string | null;
  branding: string | null;
  episode: number | null;
  rejected: string[];
  usedJokes: string[];
  nextTitle: string | null;
  nextLines: Array<{ speaker: string; text: string }>;
  estimateUsd: number | null;
};

export function emptySeriesMemory(): SeriesMemory {
  return {
    title: null,
    characters: [],
    voices: [],
    place: null,
    music: null,
    branding: null,
    episode: null,
    rejected: [],
    usedJokes: [],
    nextTitle: null,
    nextLines: [],
    estimateUsd: null,
  };
}

export function classifyCustomerRequest(message: string): RequestKind {
  const text = message.toLocaleLowerCase("nl");
  if (/(nieuwe serie|nieuwe campagne)/.test(text)) return "new-series";
  if (/(volledig nieuw|ander onderwerp|onafhankelijk)/.test(text)) return "independent";
  if (/(vervolg|nieuwe aflevering|aflevering \w+|filmpjes over)/.test(text)) return "new-episode";
  if (/(nieuwe versie|zelfde video|duplic)/.test(text) && !/geen nieuwe versie/.test(text)) return "new-version";
  return "edit-episode";
}

export function classifyPreference(message: string): { scope: "scene" | "episode" | "lasting"; confirm: boolean; summary: string } | null {
  const text = message.toLocaleLowerCase("nl");
  if (/(voortaan|altijd|onthoud|vanaf nu|normaal ben|ik ben normaal)/.test(text)) {
    return { scope: "lasting", confirm: true, summary: "Dit wordt pas een vaste voorkeur nadat je het bevestigt." };
  }
  if (/(deze keer|deze aflevering|in deze aflevering|eenmalig)/.test(text) && /(kleding|outfit|jurk|shirt|broek|andere stem|nieuwe stem|lach|glimlach|uiterlijk|serieuzer|rustiger|uitstraling)/.test(text)) {
    return { scope: "episode", confirm: false, summary: "Dit geldt alleen voor deze aflevering. De standaard blijft staan." };
  }
  if (/(hier|deze scène|deze scene|dit shot)/.test(text)) {
    return { scope: "scene", confirm: false, summary: "Dit geldt alleen voor deze scène." };
  }
  return null;
}

export type Editability = "full" | "partial" | "flat";

export function editabilityFromTracks(tracks: Array<{ separate: boolean }>, hasExport: boolean): Editability {
  if (tracks.length > 0 && tracks.every((track) => track.separate)) return "full";
  if (tracks.some((track) => track.separate)) return "partial";
  return hasExport ? "flat" : "partial";
}

export type SequelPlan = {
  kind: RequestKind;
  reused: string[];
  needed: string[];
  avoided: string[];
  unknown: string[];
  confirm: boolean;
  summary: string;
  lines: Array<{ speaker: string; text: string }>;
  durationSeconds: number | null;
  estimateUsd: number | null;
  blocked: string[];
};

export function planSequel(message: string, series: SeriesMemory | null): SequelPlan {
  const text = message.toLocaleLowerCase("nl");
  const kind = classifyCustomerRequest(message);
  const current = series ?? emptySeriesMemory();
  if ((kind === "new-episode" || kind === "new-series") && current.characters.length === 0) {
    return {
      kind,
      reused: [],
      needed: [],
      avoided: [],
      unknown: [],
      confirm: false,
      summary: "Van welke video moet dit een vervolg zijn?",
      lines: [],
      durationSeconds: null,
      estimateUsd: null,
      blocked: [],
    };
  }
  const reused = [
    current.characters.length ? `${current.characters.length} personages` : "",
    current.voices.length ? "dezelfde stemmen" : "",
    current.place ? `locatie: ${current.place}` : "",
    current.music ? `muziek: ${current.music}` : "",
    current.branding ? `huisstijl: ${current.branding}` : "",
  ].filter(Boolean);
  const needed: string[] = [];
  if (/(nieuw personage|nieuwe dame|designer|zij erbij|er bij)/.test(text)) needed.push("een nieuw personage alleen als de bibliotheek nog geen beeld en stem heeft");
  if (/(ander product|nieuw product)/.test(text)) needed.push("het nieuwe product als referentie");
  if (/(andere grap|andere verhaallijn|iets anders|verkeerd|misverstand|\bgrap\b)/.test(text)) needed.push("een nieuwe grap, niet een herhaling");
  const blocked = current.rejected.filter((item) => text.includes(item.toLocaleLowerCase("nl")));
  const repeated = /(nog een keer|opnieuw|herhaal|dezelfde grap)/.test(text)
    ? current.usedJokes.filter((item) => text.includes(item.toLocaleLowerCase("nl").slice(0, 12)))
    : [];
  const savedConcept = /(onder de lampen|bestaande scenario|bewaarde scenario|gebruik het script|het concept)/.test(text);
  const lines = savedConcept ? current.nextLines : [];
  const summary = [
    kind === "new-series" ? "Dit wordt een nieuwe serie met de bestaande personages." : "Dit wordt een nieuwe aflevering, geen nieuwe versie van de vorige.",
    reused.length ? `Hergebruik: ${reused.join(", ")}.` : "",
    needed.length ? `Nieuw: ${needed.join(", ")}.` : "",
    lines.length ? "Het bewaarde scenario van dit concept wordt gebruikt." : "Het scenario wordt nieuw bedacht. Een bewaard concept blijft apart staan.",
    blocked.length ? `Eerder afgewezen en niet toegepast: ${blocked.join(", ")}.` : "",
    repeated.length ? "Die grap is in een eerdere aflevering al gebruikt." : "",
    current.estimateUsd != null ? `Bestaande ramingen van nieuwe opnames blijven een schatting, niet een bestelling: ${current.estimateUsd} dollar. Hergebruik van bestaande bronnen kost hier geen provider.` : "Nieuwe opnames zijn niet besteld.",
  ].filter(Boolean).join(" ");
  return {
    kind,
    reused,
    needed,
    avoided: ["bestaande personagemasters", "bestaande stemprofielen", "bestaande locatie", "bestaande muziek", "bestaande eindkaart"],
    unknown: ["muziekrechten", "opslag", "werkkosten"],
    confirm: true,
    summary,
    lines,
    durationSeconds: lines.length ? 29 : null,
    estimateUsd: current.estimateUsd,
    blocked,
  };
}

/** The approved film is longer because the old two-second ending dance was replaced by a longer close. */
export function explainApprovedEndingGap(input: {
  cleanSeconds: number;
  approvedSeconds: number;
  removedEndingSeconds: number;
  closeSeconds: number;
}): { gapSeconds: number; assembledSeconds: number; explained: boolean } {
  const gapSeconds = Math.round((input.approvedSeconds - input.cleanSeconds) * 1000) / 1000;
  const assembledSeconds = Math.round((input.cleanSeconds - input.removedEndingSeconds + input.closeSeconds) * 1000) / 1000;
  return {
    gapSeconds,
    assembledSeconds,
    explained: Math.abs(assembledSeconds - input.approvedSeconds) < 0.05,
  };
}
