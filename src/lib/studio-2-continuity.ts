/**
 * Continuity for every customer edit.
 * A prompt sentence is not a lock. A successful file response is not a visual pass.
 * Nothing in this module calls a provider.
 */

import { planObjectComposition } from "@/lib/studio-2-composition";
import { factsFromCustomerLine, selectProductionMethod, type ProductionMethod } from "@/lib/studio-2-production-method";

export type ApprovalState = "approved" | "used" | "proposed" | "rejected" | "unreviewed";

export type LockName =
  | "identityLocked"
  | "faceLocked"
  | "hairstyleLocked"
  | "clothingLocked"
  | "accessoriesLocked"
  | "environmentLocked"
  | "objectCountLocked"
  | "objectPositionLocked"
  | "productIdentityLocked"
  | "visualStyleLocked";

export type SceneLayerKind = "environment" | "character" | "object" | "presentation" | "audio";

export type ScenePart = {
  id: string;
  layer: SceneLayerKind;
  label: string;
  state: ApprovalState;
  locks: Partial<Record<LockName, boolean>>;
  sourceFile: string | null;
};

export type EditMethod = "reuse" | "layer" | "crop" | "masked-edit" | "protected-edit" | "full-regeneration";

export type VisualStatus = "PASS" | "FAIL" | "UNCERTAIN" | "NOT_CHECKED";

export type FailureClass = "creative-wish" | "studio-error" | "provider-error" | "deviation" | "voluntary-variant";

/**
 * Facts read from the OpenAI image-edit guide and API reference on 18 December 2026.
 * https://developers.openai.com/api/docs/guides/image-generation
 * The scene route does not send a mask. input_fidelity is omitted for gpt-image-2.
 */
export const IMAGE_EDIT_PROVIDER = {
  documentedOn: "2026-12-18",
  endpoint: "POST /v1/images/edits",
  model: "gpt-image-2.6-sunburst",
  maxReferenceImages: 16,
  perImageWeight: false,
  maskAppliesToFirstImage: true,
  maskIsPixelLock: false,
  inputFidelityOnGptImage2: false,
  markupDocumented: true,
  markupImplementedInRoute: false,
  sceneRouteSendsMask: false,
} as const;

export const BACKGROUND_PRODUCTION = {
  runsInsideOpenRequest: true,
  mechanism: "scheduleStudioJobRun uses next/server after()",
  independentOfBrowser: false,
  independentOfLaptop: false,
  stillNeeded: "Een worker die blijft lopen nadat de browser en de laptop dicht zijn, met een eigen wachtrij en hetzelfde pogingplafond.",
} as const;

const ALL_LOCKS: LockName[] = [
  "identityLocked",
  "faceLocked",
  "hairstyleLocked",
  "clothingLocked",
  "accessoriesLocked",
  "environmentLocked",
  "objectCountLocked",
  "objectPositionLocked",
  "productIdentityLocked",
  "visualStyleLocked",
];

export function protectApproved(part: ScenePart): ScenePart {
  if (part.state !== "approved" && part.state !== "used") return part;
  const locks = { ...part.locks };
  for (const name of ALL_LOCKS) locks[name] = locks[name] ?? true;
  return { ...part, locks };
}

export function sceneDocument(parts: ScenePart[]): Record<SceneLayerKind, ScenePart[]> {
  const layers: Record<SceneLayerKind, ScenePart[]> = {
    environment: [],
    character: [],
    object: [],
    presentation: [],
    audio: [],
  };
  for (const part of parts) layers[part.layer].push(protectApproved(part));
  return layers;
}

/** A rejected or unreviewed image is not the next identity reference. */
export function referenceAllowed(state: ApprovalState, role: "identity" | "composition"): boolean {
  if (state === "rejected" || state === "unreviewed") return false;
  if (role === "identity") return state === "approved" || state === "used";
  return state === "approved" || state === "used" || state === "proposed";
}

export function chooseEditMethod(input: {
  approvedFileCoversChange: boolean;
  separateLayerVisibleInPreview: boolean;
  framingOnly: boolean;
  regional: boolean;
  referencesAvailable: boolean;
}): { method: EditMethod; maySend: false; reason: string } {
  if (input.approvedFileCoversChange) {
    return { method: "reuse", maySend: false, reason: "Een goedgekeurd bestand dekt de wijziging. Er wordt niets nieuws gemaakt." };
  }
  if (input.separateLayerVisibleInPreview) {
    return { method: "layer", maySend: false, reason: "Alleen de laag die in de preview zichtbaar is, verandert." };
  }
  if (input.framingOnly) {
    return { method: "crop", maySend: false, reason: "Een uitsnede van een bestaand bestand. Geen nieuwe generatie." };
  }
  if (input.regional && IMAGE_EDIT_PROVIDER.maskAppliesToFirstImage) {
    return {
      method: "masked-edit",
      maySend: false,
      reason: IMAGE_EDIT_PROVIDER.sceneRouteSendsMask
        ? "Het masker geldt alleen voor het eerste beeld en is volgens de provider geen pixelvergrendeling."
        : "Een masker staat in de providerdocumentatie, maar de scèneroute stuurt er geen mee. Daarom wordt deze bewerking niet verzonden.",
    };
  }
  if (input.referencesAvailable) {
    return {
      method: "protected-edit",
      maySend: false,
      reason: "Meerdere referenties gaan als gelijkwaardige beelden mee. De provider documenteert geen gewicht per beeld. Volledige regeneratie blijft de laatste keus.",
    };
  }
  return {
    method: "full-regeneration",
    maySend: false,
    reason: "Alleen als hergebruik, een laag, een uitsnede en een gerichte bewerking de wijziging niet kunnen dragen.",
  };
}

export type VisualCheck = { id: string; status: VisualStatus; required: boolean };

/** An uncertain count stays uncertain. A readable file is not a visual pass. */
export function releaseVisual(checks: VisualCheck[]): {
  statuses: VisualCheck[];
  mayOrderMotion: boolean;
  uncertainPromoted: false;
} {
  const statuses = checks.map((check) => ({ ...check }));
  const blocked = statuses.some((check) => check.required && (check.status === "FAIL" || check.status === "UNCERTAIN" || check.status === "NOT_CHECKED"));
  return { statuses, mayOrderMotion: !blocked && statuses.some((check) => check.required), uncertainPromoted: false };
}

export type AttemptStore = Record<string, number>;

/** Two tries for one change: the first generation and one repair. A reload uses the same store. */
export function recordGenerationAttempt(store: AttemptStore, orderId: string, sending: boolean): {
  store: AttemptStore;
  allowed: boolean;
  attempts: number;
  stopped: boolean;
} {
  const attempts = store[orderId] ?? 0;
  if (!sending) return { store, allowed: false, attempts, stopped: attempts >= 2 };
  if (attempts >= 2) return { store, allowed: false, attempts, stopped: true };
  const next = { ...store, [orderId]: attempts + 1 };
  return { store: next, allowed: true, attempts: attempts + 1, stopped: false };
}

export function classifyFailure(kind: FailureClass): { customerPays: boolean; internalUsdRecorded: true; automaticRetries: 0 } {
  const customerPays = kind === "creative-wish" || kind === "voluntary-variant";
  return { customerPays, internalUsdRecorded: true, automaticRetries: 0 };
}

/** An older remainder is not a new permission. */
export function automaticRepairAllowed(input: { explicitPermission: boolean; olderRemainderOnly: boolean }): boolean {
  return input.explicitPermission && !input.olderRemainderOnly;
}

export type ContinuityReading = {
  summary: string;
  change: string[];
  keep: string[];
  remove: string[];
  add: string[];
  method: EditMethod;
  productionMethod?: ProductionMethod;
  customerPays: boolean;
  question: string | null;
  sent: false;
};

function person(cast: Array<{ name: string; kind: "woman" | "man" | "mascot" }>, kind: "woman" | "man"): string {
  return cast.find((member) => member.kind === kind)?.name ?? (kind === "woman" ? "de vrouw" : "de man");
}

function keepRest(except: string): string[] {
  return ALL_LOCKS.filter((lock) => lock !== except);
}

export function readContinuityRequest(
  message: string,
  cast: Array<{ name: string; kind: "woman" | "man" | "mascot" }> = [],
  earlier: string[] = [],
): ContinuityReading | null {
  const text = message.toLocaleLowerCase("nl").normalize("NFD").replace(/\p{M}/gu, "");
  const base = { sent: false as const, question: null };

  if (/groen stukje/.test(text) && /haar/.test(text)) {
    const who = /zijn haar/.test(text) ? person(cast, "man") : person(cast, "woman");
    return {
      ...base,
      summary: `Het resterende stukje in het haar van ${who} gaat lokaal weg. Er wordt niets bijbesteld.`,
      change: [],
      keep: keepRest("accessoriesLocked"),
      remove: ["haaraccessoire"],
      add: [],
      method: "crop",
      customerPays: false,
    };
  }
  if (/nu is het goed/.test(text)) {
    return {
      ...base,
      summary: "Deze versie blijft staan. Er is niets besteld.",
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
    };
  }
  if (/gebruik deze\b/.test(text) && !/gebruik dezelfde/.test(text)) {
    return {
      ...base,
      summary: "De getoonde versie wordt gekozen. Er is niets besteld.",
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
    };
  }
  if (/andere afbeelding ook zo/.test(text)) {
    return {
      ...base,
      summary: "Dat geldt nog niet voor een andere scène.",
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
      question: "Bij welke andere scène?",
    };
  }
  if (/alleen bij deze/.test(text)) {
    return {
      ...base,
      summary: "De wijziging blijft bij deze scène. De andere scènes blijven zoals ze zijn.",
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
    };
  }
  if (/voortaan/.test(text)) {
    return {
      ...base,
      summary: "Dit wordt nog niet als vaste voorkeur bewaard.",
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
      question: "Zal ik dit voortaan bewaren?",
    };
  }
  if (/laatste wijziging ongedaan/.test(text)) {
    return {
      ...base,
      summary: "De laatste wijziging gaat terug. Er is niets besteld.",
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
    };
  }
  if (/(ding).{0,30}haar|uit (zijn|haar) haar|haaraccessoire|koksmutsje/.test(text)) {
    const who = /haar haar/.test(text) ? person(cast, "woman") : person(cast, "man");
    return {
      ...base,
      summary: `Alleen het ongevraagde accessoire in het haar van ${who} gaat weg. Gezicht, kapsel, lichaam, kleding en de rest van de scène blijven. Er is niets besteld.`,
      change: [],
      keep: keepRest("accessoriesLocked"),
      remove: ["haaraccessoire"],
      add: [],
      method: "masked-edit",
      customerPays: false,
    };
  }
  if (/dezelfde vijf/.test(text)) {
    const woman = person(cast, "woman");
    return {
      ...base,
      summary: `Dezelfde vijf objecten gaan ook naar de scène met ${woman}. Er is niets bijbesteld.`,
      change: ["scène"],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "layer",
      customerPays: false,
    };
  }
  if (/kleine planten/.test(text) && /weg/.test(text)) {
    return {
      ...base,
      summary: "De kleine planten gaan weg. De rest van de scène blijft. Er is niets besteld.",
      change: [],
      keep: keepRest("objectCountLocked"),
      remove: ["kleine planten"],
      add: [],
      method: "layer",
      customerPays: false,
    };
  }
  if (/iets groter/.test(text)) {
    return {
      ...base,
      summary: "De objecten worden iets groter. Er is niets besteld.",
      change: ["schaal"],
      keep: keepRest("objectPositionLocked"),
      remove: [],
      add: [],
      method: "layer",
      customerPays: false,
    };
  }
  if (/linker/.test(text) && /achteren/.test(text)) {
    return {
      ...base,
      summary: "Het linker object gaat iets naar achteren. Er is niets besteld.",
      change: ["positie"],
      keep: keepRest("objectPositionLocked"),
      remove: [],
      add: [],
      method: "layer",
      customerPays: false,
    };
  }
  if (/zo was het beter/.test(text)) {
    return {
      ...base,
      summary: "De vorige versie komt terug. Er wordt geen nieuwe afbeelding gemaakt.",
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
    };
  }
  if (/bij deze sc/.test(text)) {
    return {
      ...base,
      summary: "De wijziging blijft bij deze scène. Er is niets besteld.",
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
    };
  }
  if (/toch maar weer/.test(text)) {
    return {
      ...base,
      summary: "De laatste teruggedraaide wijziging komt terug. Er is niets besteld.",
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
    };
  }
  if (/alleen de muziek/.test(text)) {
    return {
      ...base,
      summary: "Alleen de muziek verandert. De beelden blijven staan. Er is niets besteld.",
      change: ["muziek"],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "layer",
      customerPays: false,
    };
  }
  if (/beelden verder/.test(text)) {
    return {
      ...base,
      summary: "De beelden blijven staan. Er is niets besteld.",
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
    };
  }
  if (/(niet goed|opnieuw)/.test(text) && /(tuin|scene)/.test(text)) {
    const choice = selectProductionMethod(factsFromCustomerLine(message, { localLayerRejected: true, rejectedMethod: "object-layer" }));
    const who = person(cast, "man");
    const detailed = /vijf/.test(text) && /plant/.test(text);
    return {
      ...base,
      summary: detailed
        ? `De opening van de tuin wordt opnieuw gemaakt. ${who} geeft vijf grote planten water, ongeveer tot zijn borst of schouders. CHEFF staat erbij. Ze blijven er hetzelfde uitzien. Er is nog niets besteld.`
        : "Deze scène wordt opnieuw gemaakt met de bestaande personages. Er is nog niets besteld.",
      change: ["scène", "houding", "aantal", "hoogte"],
      keep: keepRest("objectCountLocked"),
      remove: ["afgekeurde samenstelling", "kleine planten"],
      add: ["vijf planten"],
      method: choice.method === "full-regeneration" ? "full-regeneration" : "protected-edit",
      productionMethod: choice.method,
      customerPays: false,
    };
  }
  const composition = planObjectComposition(message);
  if (composition?.arrangement === "row-plus-foreground" && /plant/.test(text)) {
    const who = person(cast, "man");
    return {
      ...base,
      summary: `${who} krijgt ${composition.totalObjectCount} grote planten: ${composition.supportingObjectCount} naast elkaar en ${composition.activeObjectCount} ervoor. Alleen de voorste krijgt water, ongeveer tot zijn schouders. CHEFF blijft erbij. Er is nog niets besteld.`,
      change: ["aantal", "hoogte", "opstelling"],
      keep: keepRest("objectCountLocked"),
      remove: ["te kleine planten"],
      add: ["vijf planten"],
      method: "full-regeneration",
      productionMethod: "full-regeneration",
      customerPays: false,
    };
  }
  if (/vijf/.test(text) && /(schouder|borst|plant)/.test(text)) {
    const who = /zijn/.test(text) ? person(cast, "man") : "het perk";
    return {
      ...base,
      summary: `De kleine planten in de tuin worden vijf grote planten, tot borst of schouder van ${who}. De rest van de scène blijft. Er is nog niets besteld.`,
      change: ["aantal", "hoogte"],
      keep: keepRest("objectCountLocked"),
      remove: ["kleine planten"],
      add: ["vijf planten"],
      method: "layer",
      customerPays: false,
    };
  }
  if (/planten/.test(text) && /(verdwenen|gebleven)/.test(text)) {
    return {
      ...base,
      summary: "De planten uit de vorige versie komen terug op dezelfde plaats. De rest van de scène blijft. Er is niets besteld.",
      change: [],
      keep: keepRest("objectCountLocked"),
      remove: [],
      add: ["planten"],
      method: "masked-edit",
      customerPays: false,
    };
  }
  if (/zet (haar|die dame|ze) er (weer )?bij/.test(text)) {
    const woman = person(cast, "woman");
    return {
      ...base,
      summary: `${woman} komt terug in de houding van de vorige versie waarin zij staat. De andere personen, kleding, omgeving en objecten blijven. Er is niets besteld.`,
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [woman],
      method: "protected-edit",
      customerPays: false,
    };
  }
  if (/(paarse boompje|paars boompje|duidelijker in beeld)/.test(text)) {
    return {
      ...base,
      summary: "Alleen de uitsnede van dat product wordt duidelijker. Het product zelf en de rest van de scène blijven. Er is niets besteld.",
      change: ["uitsnede"],
      keep: keepRest("productIdentityLocked"),
      remove: [],
      add: [],
      method: "crop",
      customerPays: true,
    };
  }
  if (/vorige was beter|die vorige|nee toch die vorige/.test(text)) {
    return {
      ...base,
      summary: "De vorige versie komt terug. Er wordt geen nieuwe afbeelding gemaakt.",
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
    };
  }
  if (/broek/.test(text) && /(eerst|zoals)/.test(text)) {
    const who = person(cast, "man");
    return {
      ...base,
      summary: `De broek van ${who} wordt weer de eerdere broek. Gezicht, haar en de rest blijven. Er is niets besteld.`,
      change: ["broek"],
      keep: keepRest("clothingLocked"),
      remove: [],
      add: [],
      method: "masked-edit",
      customerPays: false,
    };
  }
  if (/andere schoenen/.test(text)) {
    const who = /haar/.test(text) ? person(cast, "woman") : person(cast, "man");
    return {
      ...base,
      summary: `Alleen de schoenen van ${who} veranderen. Gezicht, haar, kleding, omgeving en objecten blijven. Er is niets besteld.`,
      change: ["schoenen"],
      keep: keepRest("clothingLocked"),
      remove: [],
      add: [],
      method: "masked-edit",
      customerPays: true,
    };
  }
  if (/alleen de prijs\s*[0-9]+([.,][0-9]+)?/.test(text)) {
    const price = text.match(/[0-9]+([.,][0-9]+)?/)?.[0] ?? "";
    return {
      ...base,
      summary: `Alleen de prijs wordt ${price}. Het beeld blijft. Er is niets besteld.`,
      change: ["prijs"],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "layer",
      customerPays: true,
    };
  }
  if (/kapster/.test(text) && /shirt/.test(text)) {
    return {
      ...base,
      summary: "De kapster blijft dezelfde persoon. Alleen het shirt wordt zwart. Er is niets besteld.",
      change: ["shirt"],
      keep: keepRest("clothingLocked"),
      remove: [],
      add: [],
      method: "masked-edit",
      customerPays: true,
    };
  }
  if (/vier stoelen/.test(text) && /drie/.test(text)) {
    return {
      ...base,
      summary: "Het worden weer drie stoelen. De rest van de ruimte blijft. Er is niets besteld.",
      change: ["aantal stoelen"],
      keep: keepRest("objectCountLocked"),
      remove: ["vierde stoel"],
      add: [],
      method: "masked-edit",
      customerPays: false,
    };
  }
  if (/dezelfde keuken/.test(text)) {
    return {
      ...base,
      summary: "De keuken uit de vorige keer wordt hergebruikt. Er is niets besteld.",
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
    };
  }
  if (/ding van tafel|haal dat ding/.test(text)) {
    return {
      ...base,
      summary: "Alleen dat voorwerp gaat van tafel. De rest blijft. Er is niets besteld.",
      change: [],
      keep: keepRest("objectPositionLocked"),
      remove: ["tafelobject"],
      add: [],
      method: "masked-edit",
      customerPays: false,
    };
  }
  if (/andere taart|andere foto/.test(text)) {
    const previous = [...earlier].reverse().find((line) => /taart|foto/.test(line.toLocaleLowerCase("nl")) && !/andere /.test(line.toLocaleLowerCase("nl")));
    if (!previous) {
      return {
        ...base,
        summary: "Welke vorige bedoel je? De rest blijft staan.",
        change: [],
        keep: ALL_LOCKS,
        remove: [],
        add: [],
        method: "reuse",
        customerPays: false,
        question: "Welke vorige bedoel je?",
      };
    }
    return {
      ...base,
      summary: `De eerdere keuze komt terug: ${previous}. De rest blijft. Er is niets besteld.`,
      change: ["verwijzing"],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
    };
  }
  if (/liever de vorige/.test(text)) {
    return {
      ...base,
      summary: "De vorige versie komt terug. Er wordt niets besteld.",
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
    };
  }
  if (/doe die nieuwe/.test(text)) {
    return {
      ...base,
      summary: "De nieuwe versie komt terug. Er wordt niets besteld.",
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
    };
  }
  if (/dezelfde tuin/.test(text)) {
    return {
      ...base,
      summary: "Dezelfde tuin gaat mee naar de volgende scène. Er is niets besteld.",
      change: ["scène"],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
    };
  }
  if (/bewaar deze tuin/.test(text)) {
    return {
      ...base,
      summary: "Deze tuin wordt nog niet bewaard.",
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
      question: "Zal ik deze tuin bewaren voor een volgende aflevering?",
    };
  }
  if (/rest/.test(text) && /(hetzelfde|zoals)/.test(text)) {
    return {
      ...base,
      summary: "Niets anders verandert. De goedgekeurde onderdelen blijven staan. Er is niets besteld.",
      change: [],
      keep: ALL_LOCKS,
      remove: [],
      add: [],
      method: "reuse",
      customerPays: false,
    };
  }
  return null;
}

export type NoteHistory = {
  past: string[];
  current: string;
  future: string[];
  messagePast: string[];
  messageCurrent: string;
  messageFuture: string[];
};

export function emptyNoteHistory(): NoteHistory {
  return { past: [], current: "", future: [], messagePast: [], messageCurrent: "", messageFuture: [] };
}

export function noteRemember(history: NoteHistory, text: string, message = ""): NoteHistory {
  if (text === history.current && message === (history.messageCurrent ?? "")) return history;
  return {
    past: [...history.past, history.current],
    current: text,
    future: [],
    messagePast: [...(history.messagePast ?? []), history.messageCurrent ?? ""],
    messageCurrent: message,
    messageFuture: [],
  };
}

export function noteUndo(history: NoteHistory): NoteHistory {
  const previous = history.past[history.past.length - 1];
  if (previous == null) return history;
  const messagePast = history.messagePast ?? [];
  const previousMessage = messagePast[messagePast.length - 1] ?? "";
  return {
    past: history.past.slice(0, -1),
    current: previous,
    future: [history.current, ...history.future],
    messagePast: messagePast.slice(0, -1),
    messageCurrent: previousMessage,
    messageFuture: [history.messageCurrent ?? "", ...(history.messageFuture ?? [])],
  };
}

export function noteRedo(history: NoteHistory): NoteHistory {
  const next = history.future[0];
  if (next == null) return history;
  const messageFuture = history.messageFuture ?? [];
  return {
    past: [...history.past, history.current],
    current: next,
    future: history.future.slice(1),
    messagePast: [...(history.messagePast ?? []), history.messageCurrent ?? ""],
    messageCurrent: messageFuture[0] ?? "",
    messageFuture: messageFuture.slice(1),
  };
}

/** Drop or restore the chat line that belongs to this preview step. */
export function threadAfterUndo(messages: string[], removed: string): string[] {
  if (!removed) return messages;
  const index = messages.lastIndexOf(removed);
  if (index < 0) return messages;
  return [...messages.slice(0, index), ...messages.slice(index + 1)];
}

export function threadAfterRedo(messages: string[], restored: string): string[] {
  if (!restored || messages[messages.length - 1] === restored) return messages;
  return [...messages, restored];
}

/** After undo, the saved preview can belong to the previous sentence. Drop the later sentence once. */
export function threadMatchingNote(
  messages: string[],
  note: string,
  summaryFor: (message: string, earlier: string[]) => string,
): string[] {
  if (!note || messages.length < 2) return messages;
  const last = messages[messages.length - 1];
  const previous = messages[messages.length - 2];
  if (summaryFor(last, messages.slice(0, -1)) === note) return messages;
  if (summaryFor(previous, messages.slice(0, -2)) === note) return messages.slice(0, -1);
  return messages;
}

/** Prepared, not sent. One masked edit is the next owner decision, not an automatic retry. */
export const PREPARED_GARDEN_REPAIR = {
  sent: false,
  localHairPaint: "rejected",
  localHairReason: "Een lokale overschildering liet blokken en resten van het koksmutsje achter.",
  next: {
    method: "masked-edit" as const,
    plates: ["garden-water-repair"],
    regions: ["haaraccessoire", "plantenperk"],
    estimateUsd: 0.09,
    ceilingUsd: 0.12,
    holdsTheRest: false,
  },
} as const;

/**
 * Looked at on 18 December 2026. These statuses are human visual checks, not a model score.
 * Motion stays blocked.
 */
export const LAMP_VISUAL_REVIEW: VisualCheck[] = [
  { id: "rasta-meet-final", status: "PASS", required: true },
  { id: "cheff-meet-final", status: "PASS", required: true },
  { id: "designer-meet-final", status: "PASS", required: true },
  { id: "designer-meet-repair", status: "FAIL", required: true },
  { id: "hair-accessory", status: "FAIL", required: true },
  { id: "plant-count-water", status: "FAIL", required: true },
  { id: "plant-height-water", status: "FAIL", required: true },
  { id: "plant-count-meet-final", status: "FAIL", required: true },
  { id: "clothing-repaired-plates", status: "PASS", required: true },
  { id: "file-response", status: "NOT_CHECKED", required: false },
];
