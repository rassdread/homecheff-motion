/**
 * Customer-chat interpretation.
 * Simple settings stay deterministic. Creative writing waits for the configured model.
 * Nothing here orders a provider or moves HC.
 */

import type { CustomerDraft } from "@/lib/studio-2-customer-draft";
import { foldCustomerSpelling } from "@/lib/studio-2-intent-layers";
import { classifyCustomerRequest, classifyPreference, planSequel } from "@/lib/studio-2-series";
import { planAppearance } from "@/lib/studio-2-appearance";
import { episodeVoiceChange, planDirection } from "@/lib/studio-2-direction";
import { chooseReuseProject, classifyChangeWork, classifyReuseIntent, editBlocked, musicVolumeFor, planRecurringBrief } from "@/lib/studio-2-reuse";
import { planRepairs, resolveCustomerReference, type CustomerMemory } from "@/lib/studio-2-customer-memory";
import { audioPlanFor, brandCloseRequest, classifyAudioDirection } from "@/lib/studio-2-audio-plan";
import type { AudioEditContext } from "@/lib/studio-2-audio-edit";
import { interpretRevision, revisionSpeechCost } from "@/lib/studio-2-revision";
import { inventoryProductionRules } from "@/lib/studio-2-production-inventory";
import { QUALITY_CHECKS } from "@/lib/studio-2-quality-review";
import { applyProductSentence, type CatalogProduct, type ProductLayout } from "@/lib/studio-2-product-placement";
import { readContinuityRequest } from "@/lib/studio-2-continuity";
import { fase575CustomerLlmAllowed } from "@/lib/studio-fase575-test-access";
import { isolatedCertificationAllowed } from "@/lib/studio-fase576d-isolated-certification";

/** Official list prices, developers.openai.com, 17 December 2026. Per 1M tokens. */
export const INTERPRETATION_PRICES = {
  simple: { id: "gpt-6-luna", inputPerMillion: 0.1, cachedInputPerMillion: 0.01, outputPerMillion: 0.5 },
  creative: { id: "gpt-6.2-sol", inputPerMillion: 2, cachedInputPerMillion: 0.1, outputPerMillion: 10 },
} as const;

export type InterpretationTask = "simple" | "creative";

export function selectInterpretationModel(task: InterpretationTask, env: Record<string, string | undefined> = process.env): {
  id: string;
  task: InterpretationTask;
  reason: string;
} {
  const override = task === "simple" ? env.STUDIO_CUSTOMER_LLM_SIMPLE : env.STUDIO_CUSTOMER_LLM_CREATIVE;
  const fallback = INTERPRETATION_PRICES[task].id;
  return {
    id: override?.trim() || fallback,
    task,
    reason: task === "simple"
      ? "Een korte instelling gebruikt het goedkoopste actieve model, gpt-6-luna."
      : "Een origineel scenario gebruikt gpt-6.2-sol. Het vlaggenschip blijft buiten de klantchat.",
  };
}

export function customerLlmLiveAllowed(env: Record<string, string | undefined> = process.env): boolean {
  return env.STUDIO_CUSTOMER_LLM === "1" && Boolean(env.OPENAI_API_KEY?.trim());
}

/** Public chat stays behind STUDIO_CUSTOMER_LLM. A scoped test may open only for the allowed account. */
export function customerLlmAllowedFor(
  email?: string | null,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (!env.OPENAI_API_KEY?.trim()) return false;
  if (customerLlmLiveAllowed(env)) return true;
  if (isolatedCertificationAllowed(email, env as NodeJS.ProcessEnv)) return true;
  return fase575CustomerLlmAllowed(email, env as NodeJS.ProcessEnv);
}

/** Clear settings stay local. Open, creative or context-dependent sentences go to the model. */
export function interpretationRoute(
  message: string,
  turn: { source: string; patches: unknown[]; questions: string[] },
): "local" | "model" {
  if (turn.source === "llm-required") return "model";
  const patches = turn.patches as Array<{ setting?: string }>;
  if (turn.source === "deterministic" && patches.some((patch) => patch.setting === "continuity")) return "local";
  const text = message.toLocaleLowerCase("nl");
  if (/laat de rest hetzelfde|verder alles hetzelfde/.test(text) && turn.source === "deterministic" && (turn.patches.length > 0 || turn.questions.length > 0)) return "local";
  const concrete = /(€\s?\d|polo|blouse|sneakers|hakken|horloge)/.test(text);
  const open = /(charman|uitstraling|alsof|de rest|een ander|andere )/.test(text);
  if (open && !concrete) return "model";
  if (turn.patches.length > 0 && (concrete || turn.questions.length > 0)) return "local";
  if (turn.patches.length === 0 && turn.questions.length === 0) return "model";
  return "local";
}

export type StudioCapability = {
  id: string;
  group: string;
  executable: boolean;
  status: "ready" | "prepared" | "blocked" | "deterministic";
};

const SETTINGS: StudioCapability[] = [
  ["musicVolume", "audio", "deterministic"],
  ["spoken", "audio", "deterministic"],
  ["subtitle", "text", "deterministic"],
  ["onscreen", "text", "deterministic"],
  ["outfit", "character", "deterministic"],
  ["acting", "character", "deterministic"],
  ["sceneScope", "edit", "deterministic"],
  ["timelineCue", "edit", "deterministic"],
  ["scenarioVersion", "story", "deterministic"],
  ["background", "scene", "deterministic"],
  ["voice", "audio", "prepared"],
  ["characterFromText", "character", "prepared"],
  ["characterFromPhotos", "character", "prepared"],
  ["originalScenario", "story", "prepared"],
  ["durationSeconds", "edit", "deterministic"],
  ["font", "text", "deterministic"],
  ["textSize", "text", "deterministic"],
  ["textColor", "text", "deterministic"],
  ["textX", "text", "deterministic"],
  ["textY", "text", "deterministic"],
  ["voiceVolume", "audio", "deterministic"],
  ["ambienceVolume", "audio", "deterministic"],
  ["website", "text", "deterministic"],
  ["endCard", "text", "deterministic"],
  ["logo", "text", "deterministic"],
  ["studioCredit", "text", "deterministic"],
  ["Personages", "direction", "deterministic"],
  ["Stemmen", "direction", "deterministic"],
  ["Kleding", "direction", "deterministic"],
  ["Locaties", "direction", "deterministic"],
  ["Camera", "direction", "deterministic"],
  ["Beweging", "direction", "deterministic"],
  ["Emotie", "direction", "deterministic"],
  ["Scenario", "direction", "deterministic"],
  ["Dialogen", "direction", "deterministic"],
  ["Muziek", "direction", "deterministic"],
  ["Referenties", "direction", "deterministic"],
  ["Geluidseffecten", "direction", "deterministic"],
  ["Stijl", "direction", "deterministic"],
  ["Uitspraak", "direction", "deterministic"],
  ["Geluid", "direction", "deterministic"],
  ["Scènes", "direction", "deterministic"],
  ["Formaat", "direction", "deterministic"],
  ["Logo", "direction", "deterministic"],
  ["Eindkaart", "direction", "deterministic"],
  ["Studio-vermelding", "direction", "deterministic"],
  ["providerOrder", "commerce", "blocked"],
  ["hcCharge", "commerce", "blocked"],
  ["customerPrice", "commerce", "blocked"],
  ["publish", "commerce", "blocked"],
].map(([id, group, status]) => ({
  id,
  group,
  status: status as StudioCapability["status"],
  executable: status !== "blocked",
}));

const SETTING_ALIASES: Record<string, string> = {
  Logo: "logo",
  Eindkaart: "endCard",
  "Studio-vermelding": "studioCredit",
};

export function uniqueStudioCatalog(): { total: number; controllable: number; settings: number; blocked: number; aliases: number; explanation: string } {
  const catalog = studioCapabilityCatalog();
  const aliases = catalog.functions.filter((item) => item.id in SETTING_ALIASES).length;
  return {
    total: catalog.functions.length - aliases,
    controllable: catalog.controllable - aliases,
    settings: catalog.settings - aliases,
    blocked: catalog.blocked,
    aliases,
    explanation: "55 was 37 productieregels plus 18 instellingen. Daarna zijn de handmatige velden toegevoegd. Logo, Eindkaart en Studio-vermelding zijn dezelfde instellingen als logo, endCard en studioCredit en tellen niet nog eens mee.",
  };
}

export function studioCapabilityCatalog(): { functions: StudioCapability[]; settings: number; blocked: number; controllable: number } {
  const fromRules: StudioCapability[] = inventoryProductionRules().rules.map((rule) => ({
    id: rule.id,
    group: "production-rule",
    status: rule.className === "E" ? "blocked" : rule.className === "C" ? "prepared" : "ready",
    executable: rule.className !== "E",
  }));
  const functions = [...fromRules, ...SETTINGS];
  return {
    functions,
    settings: SETTINGS.length,
    blocked: functions.filter((item) => !item.executable).length,
    controllable: functions.filter((item) => item.executable).length,
  };
}

export type ProductionPatch = {
  setting: string;
  value: string | number;
  scope: "scene" | "video" | "project" | "character";
  character?: string;
};

export type ScenarioDraft = {
  title: string;
  lines: Array<{ speaker: string; text: string }>;
};

export type CustomerTurn = {
  source: "deterministic" | "llm" | "llm-required" | "llm-failed" | "simulated";
  model: string | null;
  patches: ProductionPatch[];
  rejected: string[];
  questions: string[];
  scenarios: ScenarioDraft[];
  executable: false;
  providerCalls: 0;
  hcReserved: 0;
  summary: string;
};

const TECHNICAL_IN_STORY = /(broek blijft|zolen blijven|grijze broek|witte zool)/i;

function emptyTurn(source: CustomerTurn["source"], summary: string, model: string | null = null): CustomerTurn {
  return {
    source,
    model,
    patches: [],
    rejected: [],
    questions: [],
    scenarios: [],
    executable: false,
    providerCalls: 0,
    hcReserved: 0,
    summary,
  };
}

export function validateModelInterpretation(raw: unknown, input: { askedForClothingJoke: boolean; confirmedPreference: boolean; pinned: string[] }): CustomerTurn {
  const row = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const turn = emptyTurn("simulated", typeof row.summary === "string" ? row.summary : "Voorstel gecontroleerd.");
  const patches = Array.isArray(row.patches) ? row.patches : [];
  const known = new Set(studioCapabilityCatalog().functions.filter((item) => item.executable).map((item) => item.id));
  for (const item of patches) {
    if (!item || typeof item !== "object") continue;
    const patch = item as Partial<ProductionPatch>;
    if (typeof patch.setting !== "string" || !known.has(patch.setting)) {
      turn.rejected.push(String(patch.setting ?? "onbekend"));
      continue;
    }
    if (input.pinned.includes(patch.setting)) {
      turn.rejected.push(`${patch.setting} staat vast`);
      continue;
    }
    if (patch.setting === "originalScenario" && input.confirmedPreference !== true && row.remember === true) {
      turn.rejected.push("voorkeur zonder bevestiging");
      continue;
    }
    turn.patches.push({
      setting: patch.setting,
      value: typeof patch.value === "number" || typeof patch.value === "string" ? patch.value : "",
      scope: patch.scope === "scene" || patch.scope === "project" || patch.scope === "character" ? patch.scope : "video",
      character: typeof patch.character === "string" ? patch.character : undefined,
    });
  }
  const scenarios = Array.isArray(row.scenarios) ? row.scenarios : [];
  for (const item of scenarios) {
    if (!item || typeof item !== "object") continue;
    const scenario = item as ScenarioDraft;
    const lines = Array.isArray(scenario.lines) ? scenario.lines.filter((line) => line && typeof line.text === "string" && typeof line.speaker === "string") : [];
    if (!input.askedForClothingJoke && lines.some((line) => TECHNICAL_IN_STORY.test(line.text))) {
      turn.rejected.push("technische correctie in het scenario");
      continue;
    }
    turn.scenarios.push({ title: typeof scenario.title === "string" ? scenario.title : "Scenario", lines });
  }
  if (row.remember === true && !input.confirmedPreference) turn.rejected.push("duurzame voorkeur niet bevestigd");
  turn.questions = Array.isArray(row.questions) ? row.questions.filter((item) => typeof item === "string") : [];
  return turn;
}

function replaceNamed(current: string, value: string): string {
  const match = /^(.+?) → (.+)$/.exec(value);
  if (!match) return value;
  return current.includes(match[1]) ? current.split(match[1]).join(match[2]) : current;
}

function musicPatch(text: string): ProductionPatch | null {
  if (!/(muziek|music)/.test(text)) return null;
  if (/(20|twintig)\s*procent/.test(text) && /(zachter|softer|quieter)/.test(text)) return { setting: "musicVolume", value: 0.8, scope: "video" };
  if (/(zachter|softer|quieter)/.test(text)) return { setting: "musicVolume", value: 0.22, scope: "video" };
  if (/(harder|louder)/.test(text)) return { setting: "musicVolume", value: 0.7, scope: "video" };
  if (/(stop|stopt)/.test(text)) return { setting: "timelineCue", value: "music-stop", scope: "scene" };
  return null;
}

export function planLocalTextEdit(message: string): CustomerTurn | null {
  const text = message.toLocaleLowerCase("nl");
  const word = text.match(/woord\s+(\S+)\s+in\s+(\S+)/);
  const swap = text.match(/verander\s+(\S+)\s+in\s+(\S+)/);
  const price = text.match(/€\s?(\d+[.,]\d{2})[\s\S]{0,80}€\s?(\d+[.,]\d{2})/);
  const website = /website/.test(text);
  const textLayer = /alleen in de ondertiteling|gesproken tekst hetzelfde/.test(text);
  const softer = /(muziek|music)/.test(text) && /(iets zachter|zachter|softer|quieter)/.test(text);
  if (!word && !swap && !price && !website && !textLayer && !softer) return null;
  const subtitleOnly = /alleen in de ondertiteling/.test(text);
  const spokenSame = /gesproken tekst hetzelfde/.test(text);
  const spokenChange = /laat (hem|haar|mij) .+ zeggen/.test(text);
  if (spokenChange && !subtitleOnly) {
    const turn = emptyTurn("deterministic", "Alleen die zin wordt opnieuw voorbereid. Er is nog niets besteld.");
    turn.patches = [{ setting: "spoken", value: "nieuwe zin, nog niet besteld", scope: "scene" }];
    return turn;
  }
  const explicit = Boolean(price || swap || softer || subtitleOnly || spokenSame || website);
  if (word && !explicit) {
    const turn = emptyTurn("deterministic", "Wil je dit alleen in de tekst aanpassen of ook laten uitspreken? Er is niets besteld.");
    turn.questions = ["Wil je dit alleen in de tekst aanpassen of ook laten uitspreken?"];
    return turn;
  }
  const turn = emptyTurn("deterministic", "Alleen de genoemde tekst en het geluid veranderen. Er komt geen nieuwe stem, geen nieuw beeld en geen lipsync.");
  const patches: CustomerTurn["patches"] = [];
  if (price) patches.push({ setting: "onscreen", value: `€${price[1]} → €${price[2]}`, scope: "scene" });
  const from = word?.[1] ?? (!subtitleOnly ? swap?.[1] : swap?.[1]);
  const to = word?.[2] ?? swap?.[2];
  if (from && to) {
    const replacement = `${from} → ${to}`;
    if (!subtitleOnly) patches.push({ setting: "spoken", value: replacement, scope: "scene" });
    patches.push({ setting: "subtitle", value: replacement, scope: "scene" });
    patches.push({ setting: "onscreen", value: replacement, scope: "scene" });
  }
  if (website) patches.push({ setting: "website", value: "website", scope: "project" });
  if (softer) patches.push({ setting: "musicVolume", value: /iets zachter/.test(text) ? "softer" : 0.22, scope: "video" });
  turn.patches = patches;
  return turn;
}

function planHearFirst(message: string): CustomerTurn | null {
  const text = message.toLocaleLowerCase("nl");
  if (!/(eerst even horen|daarna pas de bewegingen)/.test(text)) return null;
  const turn = emptyTurn("deterministic", "Eerst de hoorbare aflevering, met stemmen, muziek en geluid. Beweging komt pas daarna. Er is niets besteld.");
  turn.patches = [
    { setting: "scenarioVersion", value: "audio-eerst", scope: "project" },
    { setting: "timelineCue", value: "spraak-voor-beweging", scope: "project" },
  ];
  return turn;
}

function planProductionChoice(message: string): CustomerTurn | null {
  const text = message.toLocaleLowerCase("nl");
  if (!/(aanbevolen versie|aanbevolen uitvoering)/.test(text)) return null;
  const turn = emptyTurn("deterministic", "De aanbevolen uitvoering blijft het uitgangspunt. De personages blijven. Geluid en gesprek lopen over elkaar heen. Er is niets besteld.");
  turn.patches = [
    { setting: "scenarioVersion", value: "aanbevolen", scope: "project" },
    { setting: "timelineCue", value: "overlappend", scope: "project" },
  ];
  if (/vlot/.test(text)) turn.patches.push({ setting: "durationSeconds", value: "vlot", scope: "project" });
  if (/zelfde personage/.test(text)) turn.patches.push({ setting: "sceneScope", value: "zelfde personages", scope: "project" });
  return turn;
}

function planSceneMove(message: string): CustomerTurn | null {
  const text = message.toLocaleLowerCase("nl");
  const places = ["tuin", "atelier", "winkel", "keuken"].filter((place) => new RegExp(`\\b${place}\\b`).test(text));
  const mascotInPlace = /(cartoon|mascotte)/.test(text) && /(winkel|tuin|atelier|straat|keuken)/.test(text);
  const moves = places.length > 0 && /(lopen|mee|volg|naar haar|naar zijn|naar de)/.test(text);
  if (!mascotInPlace && !moves) return null;
  const style = "De omgeving blijft fotorealistisch. Alleen een fictieve mascotte houdt de gestileerde 3D-stijl. Een echte persoon blijft fotorealistisch. Een nieuwe locatie verandert de seriestijl niet.";
  const parts = [style];
  if (/water/.test(text)) parts.push("Eerst de handeling in de bestaande omgeving.");
  if (/(hakken|nader|dichterbij)/.test(text)) parts.push("Het geluid begint buiten beeld en wordt de aanleiding om zich om te draaien.");
  if (/(loop maar mee|lopen achter|volg)/.test(text)) parts.push("De anderen volgen in korte shots.");
  if (places.some((place) => place !== "tuin")) parts.push(`De nieuwe plek is ${places.filter((place) => place !== "tuin").join(", ")}. De eerdere plek blijft beschikbaar.`);
  if (/(eindigt|reclame)/.test(text)) parts.push("De afsluiting blijft in de nieuwe plek. Er is niets besteld.");
  const turn = emptyTurn("deterministic", parts.join(" "));
  turn.patches = [
    { setting: "stijl", value: "fotorealistische omgeving, gestileerde mascotte, fotorealistische persoon", scope: "project" },
    { setting: "locaties", value: places.join(", ") || "bestaande omgeving", scope: "project" },
  ];
  return turn;
}

export function missingPersonRestore(
  message: string,
  cast: Array<{ name: string; kind: "woman" | "man" | "mascot" }>,
): { person: string; keep: string; summary: string } | null {
  const text = message.toLocaleLowerCase("nl");
  const gone = /(dame|zij|haar|hij|hem)/.test(text) && /(weg|verdwenen|ineens)/.test(text) && /(terug|zoals ze eerst|zoals hij eerst)/.test(text);
  if (!gone) return null;
  const wantsWoman = /(dame|zij|haar|ze)/.test(text);
  const person = cast.find((member) => (wantsWoman ? member.kind === "woman" : member.kind === "man"))?.name;
  if (!person) return null;
  const keep = /(tuin|kleding|hetzelfde)/.test(text) ? "tuin en de huidige kleding blijven" : "de rest blijft";
  return {
    person,
    keep,
    summary: `${person} is degene die weg is. De vorige versie waarin ${person} staat is de houding. ${keep}. Er wordt niets nieuws besteld.`,
  };
}

export function planCustomerTurn(input: {
  message: string;
  earlier?: string[];
  pinned?: string[];
  confirmedPreference?: boolean;
  modelPayload?: unknown;
  memory?: CustomerMemory;
  projects?: Array<{ id: string; title: string }>;
  selectedTitle?: string | null;
  separateAudio?: boolean | null;
  audio?: AudioEditContext;
  products?: CatalogProduct[];
  productLayout?: ProductLayout;
  cast?: Array<{ name: string; kind: "woman" | "man" | "mascot" }>;
}): CustomerTurn {
  const text = foldCustomerSpelling(input.message);
  const continuity = (input.memory?.proposals.length ?? 0) > 0 && /vorige was leuker/.test(foldCustomerSpelling(input.message))
    ? null
    : readContinuityRequest(input.message, input.cast ?? [], input.earlier ?? []);
  if (continuity && !(/alleen de muziek/.test(text) && /(zachter|softer|harder|louder)/.test(text))) {
    const turn = emptyTurn("deterministic", continuity.summary);
    turn.patches = [
      { setting: "continuity", value: continuity.method, scope: "project" },
      { setting: "sceneScope", value: continuity.keep.join(", "), scope: "project" },
    ];
    if (/vorige grap was leuker/.test(text)) turn.patches.push({ setting: "scenarioVersion", value: "previous", scope: "project" });
    if (/(kleding|outfit)/.test(text)) turn.patches.push({ setting: "outfit", value: "reuse-approved", scope: "character" });
    turn.questions = [continuity.question ?? "Er is niets besteld."];
    return turn;
  }
  const restored = missingPersonRestore(input.message, input.cast ?? []);
  if (restored) {
    const turn = emptyTurn("deterministic", restored.summary);
    turn.patches = [{ setting: "sceneScope", value: restored.person, scope: "project" }, { setting: "outfit", value: restored.keep, scope: "project" }];
    turn.questions = ["Deze herstelbewerking wordt niet opnieuw besteld."];
    return turn;
  }
  if (input.products && input.productLayout) {
    const placed = applyProductSentence(input.products, input.productLayout, input.message);
    if (placed.handled) {
      const turn = emptyTurn("deterministic", placed.summary);
      turn.patches = [{ setting: "productLayout", value: JSON.stringify(placed.layout), scope: "project" }];
      return turn;
    }
  }
  const pinned = input.pinned ?? [];
  const clothingJoke = /(grap|grappig|joke)/.test(text) && /(broek|jeans)/.test(text);
  if (input.modelPayload) {
    const accepted = validateModelInterpretation(input.modelPayload, {
      askedForClothingJoke: clothingJoke,
      confirmedPreference: Boolean(input.confirmedPreference),
      pinned,
    });
    accepted.source = "simulated";
    return accepted;
  }
  const brand = brandCloseRequest(input.message, true);
  if (brand) {
    const turn = emptyTurn("deterministic", brand.summary);
    turn.patches = [{ setting: "spoken", value: brand.allowed ? "merkzin hergebruiken" : "niet delen", scope: "project" }];
    return turn;
  }
  if (/(langzamer|slower)/.test(text) && /(stem|voice)/.test(text)) {
    const turn = emptyTurn("deterministic", "Het stemmodel stuurt geen tempo. Een drogere toon zit niet in de verstuurde instellingen. Er is niets gewijzigd en niets besteld.");
    turn.questions = ["Het stemmodel stuurt geen tempo. Een drogere toon kan alleen in een nieuwe opname, en die is niet besteld."];
    return turn;
  }
  if (/(hou hem zoals hij was|zoals hij was|vorige was leuker)/.test(text) && !/aflevering|kleding|outfit|grap/.test(text)) {
    const earlier = input.memory?.proposals ?? [];
    const selected = earlier.findIndex((item) => item.id === input.memory?.selectedId);
    const previous = selected > 0
      ? earlier[selected - 1]
      : selected === 0
        ? null
        : earlier.length > 1
          ? earlier[earlier.length - 2]
          : earlier[0] ?? null;
    if (!previous) {
      const turn = emptyTurn("deterministic", "Welke vorige versie moet terug?");
      turn.questions = ["Welke vorige versie moet terug?"];
      return turn;
    }
    const turn = emptyTurn("deterministic", "De vorige versie komt terug. Er is niets besteld.");
    turn.patches = [{ setting: "spoken", value: previous.lines.map((line) => line.text).join(" "), scope: "project" }, { setting: "scenarioVersion", value: previous.id, scope: "project" }];
    return turn;
  }
  if (/(eigen stem|my own voice|mijn stem)/.test(text)) {
    const own = input.audio?.selectedSpeaker;
    if (!own) {
      const turn = emptyTurn("deterministic", "Welke eigen stem moet ik gebruiken?");
      turn.questions = ["Welke eigen stem moet ik gebruiken?"];
      return turn;
    }
    const turn = emptyTurn("deterministic", `${own} blijft de stem. De prijs schuift naar het einde. Er is niets besteld.`);
    turn.patches = [{ setting: "voice", value: own, scope: "project" }, { setting: "timelineCue", value: "price-at-end", scope: "video" }];
    return turn;
  }
  if (/(plekjes|plekken vrij|places left)/.test(text)) {
    const tomorrow = new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", day: "numeric", month: "long" }).format(new Date(Date.now() + 24 * 60 * 60 * 1000));
    const count = text.match(/(\w+) plek/)?.[1] ?? "drie";
    const turn = emptyTurn("deterministic", `Dit wordt een bericht over vrije plekken op ${tomorrow}. Er is geen tijd of prijs bij verzonnen.`);
    turn.patches = [{ setting: "onscreen", value: `${tomorrow}: nog ${count} plekken vrij`, scope: "video" }];
    return turn;
  }
  if (/(\d+|drie|twee|vier).{0,12}voor\s+(\d+|een|twee|drie|vier|vijf)/.test(text) && /(euro|€)/.test(text)) {
    if (!input.selectedTitle) {
      const turn = emptyTurn("deterministic", "Bij welk product hoort die aanbieding?");
      turn.questions = ["Bij welk product hoort die aanbieding?"];
      return turn;
    }
    const offer = text.match(/(\d+|drie|twee|vier).{0,16}euro/)?.[0] ?? "de aanbieding";
    const turn = emptyTurn("deterministic", `De aanbieding geldt voor ${input.selectedTitle}.`);
    turn.patches = [{ setting: "onscreen", value: `${input.selectedTitle}: ${offer}`, scope: "video" }];
    return turn;
  }
  if (/(alleen de datum|only the date)/.test(text) && !/\d{1,2}\s+[a-zà-ÿ]+|\d{1,2}[/-]\d{1,2}/.test(text)) {
    const turn = emptyTurn("deterministic", "Welke datum moet het worden? De rest blijft staan.");
    turn.questions = ["Welke datum moet het worden?"];
    return turn;
  }
  if (/(stoerder|tougher)/.test(text) && !/(muziek|music|stop|twintig)/.test(text)) {
    const turn = emptyTurn("deterministic", "Alleen de blik wordt stoerder. Kleding, stem en de rest blijven.");
    turn.patches = [{ setting: "acting", value: "stoerdere blik", scope: "scene", character: /sergio/.test(text) ? "Sergio" : undefined }];
    return turn;
  }
  const multiRepairEarly = /(broek|kleding)/.test(text) && /(muziek|music)/.test(text) && /(tomaat|afgesneden)/.test(text);
  if (input.audio && !multiRepairEarly) {
    const revision = interpretRevision(input.message, input.audio);
    if (revision) {
      const cost = revisionSpeechCost(revision);
      const turn = emptyTurn("deterministic", revision.changes.map((item) => item.summary).join(" "));
      turn.patches = revision.changes
        .filter((item) => item.value !== "vraag")
        .map((item) => ({ setting: item.kind, value: item.subtitle ? `${item.value} | ${item.subtitle}` : item.value, scope: "scene" as const }));
      if (cost > 0) turn.questions = [`Nieuwe stem, geraamd $${cost.toFixed(4)}, maximaal $0.05. Er is niets besteld.`];
      if (revision.changes.some((item) => item.value === "vraag")) turn.questions = ["Welke drie dingen moeten samen veranderen? Er is niets besteld."];
      return turn;
    }
  }
  const hearFirst = planHearFirst(input.message);
  if (hearFirst) return hearFirst;
  const otherAudio = audioPlanFor(input.message);
  if (otherAudio.id !== "lamp") {
    const turn = emptyTurn("deterministic", "Dit blijft een audiovoorstel. Er is niets besteld.");
    turn.patches = [
      { setting: "scenarioVersion", value: otherAudio.id, scope: "project" },
      { setting: "timelineCue", value: otherAudio.first, scope: "project" },
    ];
    return turn;
  }
  const productionChoice = planProductionChoice(input.message);
  if (productionChoice) return productionChoice;
  const reuseIntent = classifyReuseIntent(input.message);
  const creativeWriting = /(bedenk|verzin|drie andere|nieuw verhaal|iets leuks|doorsturen|ondeugend|grappige promotie)/.test(text)
    && !/(muziekvolume|alleen de muziek)/.test(text);
  if (reuseIntent === "cost") {
    const work = classifyChangeWork(input.message);
    const turn = emptyTurn("deterministic", `${work.summary} Dit is een vergelijking, geen bestelling.`);
    turn.questions = ["Dit is een kostenvergelijking. Er wordt niets besteld."];
    return turn;
  }
  if (reuseIntent === "brainstorm" && !creativeWriting) {
    const turn = emptyTurn("deterministic", "Dit blijft een idee. Er wordt geen bestaand project gewijzigd.");
    turn.questions = ["Wil je dit idee later als productie uitwerken?"];
    return turn;
  }
  if (reuseIntent === "independent" && !creativeWriting) {
    const turn = emptyTurn("deterministic", "Dit wordt een zelfstandig nieuw project. Bestaande producties blijven staan.");
    turn.questions = input.memory?.series.characters.length ? ["Welke personages gaan mee naar het nieuwe project?"] : [];
    return turn;
  }
  if ((reuseIntent === "template" || reuseIntent === "campaign") && !creativeWriting) {
    const choice = chooseReuseProject(input.message, input.projects ?? [], input.selectedTitle ?? input.memory?.templateTitle ?? null);
    const brief = planRecurringBrief(input.message, input.memory?.business ?? null);
    if (choice.question && !choice.title) {
      const turn = emptyTurn("deterministic", choice.question);
      turn.questions = [choice.question];
      return turn;
    }
    const work = classifyChangeWork(input.message);
    const turn = emptyTurn("deterministic", brief?.summary || `${choice.title || "De gekozen video"} blijft intact en wordt de basis van een nieuw project. ${work.summary}`);
    turn.questions = brief?.questions ?? [];
    if (choice.title) turn.patches.push({ setting: "basis", value: choice.title, scope: "project" });
    if (input.memory?.business?.presentation.presenter) turn.patches.push({ setting: "Personages", value: input.memory.business.presentation.presenter, scope: "project" });
    if (brief?.aspect) turn.patches.push({ setting: "Formaat", value: brief.aspect, scope: "project" });
    return turn;
  }
  const blockedEdit = editBlocked(input.message, input.separateAudio === true);
  if (blockedEdit && reuseIntent === "edit" && input.separateAudio === false) {
    const volume = input.separateAudio === false ? null : musicPatch(text);
    const turn = emptyTurn("deterministic", volume ? "Het muziekvolume staat als voorstel. Uitvoeren wacht tot muziek en stem gescheiden zijn. Er is niets besteld." : blockedEdit);
    if (volume) turn.patches = [volume];
    turn.questions = [blockedEdit];
    if (/(voortaan|onthoud)/.test(text) && !input.confirmedPreference) {
      turn.questions.push("Wil je dit voor volgende video's bewaren?");
    }
    return turn;
  }
  const percent = musicVolumeFor(input.message, 1);
  if (percent != null && input.separateAudio === true) {
    const turn = emptyTurn("deterministic", "Alleen de muziek wordt 20 procent zachter. De stem blijft staan.");
    turn.patches = [{ setting: "musicVolume", value: percent, scope: "video" }];
    return turn;
  }
  const requestKind = classifyCustomerRequest(text);
  if (requestKind === "new-episode" || requestKind === "new-series") {
    const sequel = planSequel(input.message, input.memory?.series ?? null);
    const turn = emptyTurn("deterministic", sequel.summary);
    if (sequel.reused.length === 0) {
      turn.questions = [sequel.summary];
      return turn;
    }
    turn.scenarios = sequel.lines.length ? [{ title: input.memory?.series.nextTitle || "Nieuwe aflevering", lines: sequel.lines }] : [];
    const names = [...(input.memory?.series.characters ?? [])];
    if (sequel.needed.some((item) => item.includes("personage"))) names.push("nieuw personage");
    const sequelPatches: ProductionPatch[] = [
      { setting: "Personages", value: names.join(", "), scope: "project" },
      { setting: "Locaties", value: input.memory?.series.place ?? "", scope: "project" },
      { setting: "Muziek", value: input.memory?.series.music ?? "", scope: "project" },
      { setting: "Scenario", value: sequel.lines.map((line) => `${line.speaker}: ${line.text}`).join(" | "), scope: "project" },
    ];
    turn.patches = sequelPatches.filter((patch) => patch.value);
    turn.rejected = sequel.blocked;
    return turn;
  }
  if (input.memory) {
    const reference = resolveCustomerReference(input.message, input.memory);
    if (reference.applied || reference.question || reference.adviceOnly) {
      const turn = emptyTurn("deterministic", reference.summary);
      turn.patches = reference.patches.filter((patch) => !pinned.includes(patch.setting));
      turn.questions = reference.question ? [reference.question] : [];
      return turn;
    }
  }
  if (/(zachter|softer)/.test(text) && /(harder|louder)/.test(text) && /(muziek|music)/.test(text)) {
    const turn = emptyTurn("deterministic", "De muziek kan niet tegelijk zachter en harder.");
    turn.questions = ["Wil je de muziek zachter of harder?"];
    return turn;
  }
  const textEdit = planLocalTextEdit(input.message);
  if (textEdit?.patches.some((patch) => patch.setting === "onscreen" || patch.setting === "spoken")) return textEdit;
  if (textEdit?.questions.some((question) => /uitspreken/.test(question))) return textEdit;
  const multiRepair = /(broek|kleding)/.test(text) && /(muziek|music)/.test(text) && /(tomaat|afgesneden)/.test(text);
  const combinedAudio = /(muziek|music)/.test(text) && /(stoerder|tougher|kleding|outfit|achtergrond|background|vorige grap|vorige scenario|stop(?:pen)? (?:bij|op)|twintig)/.test(text);
  const audioDirection = multiRepair || combinedAudio ? null : classifyAudioDirection(input.message, input.audio);
  if (audioDirection) {
    if (audioDirection.question) {
      const turn = emptyTurn("deterministic", "Er is niets besteld.");
      turn.questions = [audioDirection.question];
      return turn;
    }
    const turn = emptyTurn("deterministic", audioDirection.summary);
    const volume = audioDirection.setting === "musicVolume" ? musicPatch(text) : null;
    turn.patches = [volume ?? { setting: audioDirection.setting, value: audioDirection.value, scope: "scene" }].filter((patch) => !pinned.includes(patch.setting));
    if (!audioDirection.local) turn.questions = [`Nieuwe stemopname, geraamd $${audioDirection.costUsd.toFixed(4)}. Er is niets besteld.`];
    if (/(voortaan|onthoud)/.test(text) && !input.confirmedPreference) turn.questions.push("Wil je dit voor volgende video's bewaren?");
    return turn;
  }
  const wordEdit = multiRepair || combinedAudio ? null : planLocalTextEdit(input.message);
  if (wordEdit) return wordEdit;
  const sceneMove = planSceneMove(input.message);
  if (sceneMove) return sceneMove;
  const appearance = multiRepair || creativeWriting || /ondertitel/.test(text) ? null : planAppearance(text);
  const direction = planDirection(input.message);
  if (appearance && direction?.kind === "overlapping-close") {
    const turn = emptyTurn("deterministic", `${direction.summary} ${appearance.summary}`);
    turn.questions = appearance.questions;
    if (appearance.episodeLook) turn.patches.push({ setting: "outfit", value: appearance.episodeLook, scope: "project" });
    if (appearance.hair) turn.patches.push({ setting: "kapsel", value: appearance.hair, scope: "project" });
    if (appearance.acting) turn.patches.push({ setting: "acting", value: appearance.acting, scope: "project" });
    if (appearance.excluded.length) turn.patches.push({ setting: "accessoires", value: `niet: ${appearance.excluded.join(", ")}`, scope: "project" });
    if (appearance.namedLook) turn.patches.push({ setting: "look", value: `${appearance.namedLook.action}:${appearance.namedLook.name}`, scope: "character" });
    if (appearance.keepIdentity) turn.patches.push({ setting: "identiteit", value: "behouden", scope: "character" });
    if (appearance.othersUnchanged) turn.patches.push({ setting: "andere personages", value: "ongewijzigd", scope: "project" });
    if (appearance.characterName) turn.patches.push({ setting: "personage", value: appearance.characterName, scope: "character" });
    if (appearance.kept.length) turn.patches.push({ setting: "behouden", value: appearance.kept.join(", "), scope: "character" });
    turn.patches.push({ setting: "stijl", value: "bestaande stijl", scope: "character" });
    turn.patches.push({ setting: "timelineCue", value: "spoken-close-overlap", scope: "project" });
    return turn;
  }
  if (appearance) {
    const turn = emptyTurn("deterministic", appearance.summary);
    turn.questions = appearance.questions;
    if (appearance.episodeLook) turn.patches.push({ setting: "outfit", value: appearance.episodeLook, scope: "project" });
    if (appearance.hair) turn.patches.push({ setting: "kapsel", value: appearance.hair, scope: "project" });
    if (appearance.acting) turn.patches.push({ setting: "acting", value: appearance.acting, scope: "project" });
    if (appearance.excluded.length) turn.patches.push({ setting: "accessoires", value: `niet: ${appearance.excluded.join(", ")}`, scope: "project" });
    if (appearance.namedLook) turn.patches.push({ setting: "look", value: `${appearance.namedLook.action}:${appearance.namedLook.name}`, scope: "character" });
    if (appearance.keepIdentity) turn.patches.push({ setting: "identiteit", value: "behouden", scope: "character" });
    if (appearance.othersUnchanged) turn.patches.push({ setting: "andere personages", value: "ongewijzigd", scope: "project" });
    if (appearance.characterName) turn.patches.push({ setting: "personage", value: appearance.characterName, scope: "character" });
    if (appearance.kept.length) turn.patches.push({ setting: "behouden", value: appearance.kept.join(", "), scope: "character" });
    turn.patches.push({ setting: "stijl", value: "bestaande stijl", scope: "character" });
    return turn;
  }
  if (direction) {
    const turn = emptyTurn("deterministic", direction.summary);
    turn.questions = direction.questions;
    if (direction.acting) turn.patches.push({ setting: "acting", value: direction.acting, scope: direction.scope === "scene" ? "scene" : "project" });
    if (direction.spoken) turn.patches.push({ setting: "spoken", value: direction.spoken, scope: "project" });
    if (direction.kind !== "acting") {
      const cue = direction.kind === "overlapping-close" ? "spoken-close-overlap" : direction.kind === "synced-close" ? "spoken-close-synced" : "spoken-close";
      turn.patches.push({ setting: "timelineCue", value: cue, scope: "project" });
    }
    return turn;
  }
  const voiceOnce = episodeVoiceChange(input.message);
  if (voiceOnce) {
    const turn = emptyTurn("deterministic", voiceOnce.voiceNote);
    turn.patches = [{ setting: "voice", value: "episode-only", scope: "project" }];
    return turn;
  }
  const preference = classifyPreference(text);
  if (preference?.confirm) {
    const turn = emptyTurn("deterministic", preference.summary);
    turn.questions = [preference.summary];
    return turn;
  }
  if (preference) {
    const turn = emptyTurn("deterministic", preference.summary);
    turn.patches = [{ setting: "outfit", value: preference.scope, scope: preference.scope === "scene" ? "scene" : "project" }];
    return turn;
  }
  if (/(laat de gesproken tekst|gesproken tekst blijft|spoken text stays)/.test(text)) {
    const turn = emptyTurn("deterministic", "De gesproken tekst blijft zoals hij is. De andere wijzigingen blijven staan.");
    turn.questions = ["De gesproken tekst blijft zoals hij is. De andere wijzigingen blijven staan."];
    return turn;
  }
  if (/(alleen de website|alleen het einde|website op het einde|only the website)/.test(text)) {
    const url = text.match(/[a-z0-9.-]+\.[a-z]{2,}/);
    if (!url) {
      const turn = emptyTurn("deterministic", "Welke website moet op het einde?");
      turn.questions = ["Welke website moet op het einde?"];
      return turn;
    }
    const turn = emptyTurn("deterministic", "Alleen de website op het einde verandert.");
    turn.patches = [{ setting: "website", value: url[0], scope: "video" }];
    return turn;
  }
  if (/(zachter|softer)/.test(text) && /(harder|louder)/.test(text) && /(muziek|music)/.test(text)) {
    const turn = emptyTurn("deterministic", "De muziek kan niet tegelijk zachter en harder.");
    turn.questions = ["Wil je de muziek zachter of harder?"];
    return turn;
  }
  if (/(lach|glimlach)/.test(text) && /(te breed|te groot)/.test(text)) {
    const turn = emptyTurn("deterministic", "De glimlach wordt in deze scène kleiner. De stem en de rest blijven.");
    turn.patches = [{ setting: "acting", value: "kleinere glimlach", scope: "scene" }];
    return turn;
  }
  if (/(iets langer zien|langer in beeld)/.test(text)) {
    const turn = emptyTurn("deterministic", "Alleen dat shot blijft langer in beeld. Er wordt geen nieuw beeld besteld.");
    turn.patches = [{ setting: "timelineCue", value: "extend-shot", scope: "scene" }];
    return turn;
  }
  if (/(zelfverzekerder|verbaasder|verbaasd)/.test(text)) {
    const turn = emptyTurn("deterministic", "Alleen de speelstijl van dit moment verandert.");
    const name = /rasta/.test(text) ? "Rasta" : /cheff/.test(text) ? "CHEFF" : /sergio/.test(text) ? "Sergio" : undefined;
    turn.patches = [{ setting: "acting", value: /verbaas/.test(text) ? "verbaasder" : "zelfverzekerder", scope: "scene", character: name }];
    return turn;
  }
  const creative = creativeWriting;
  const patches: ProductionPatch[] = [];
  const music = musicPatch(text);
  if (music && !pinned.includes(music.setting)) patches.push(music);
  if (/(twintig|twenty)/.test(text) && /(stop|stopt)/.test(text)) {
    patches.push({ setting: "timelineCue", value: "music-stop:twintig", scope: "scene" });
  }
  if (/(stoerder|tougher|(^|\s)stoer(\s|$))/.test(text)) {
    patches.push({ setting: "acting", value: "stoerdere blik", scope: "scene", character: /sergio/.test(text) ? "Sergio" : undefined });
  }
  if (/(dezelfde kleding|same clothes|vorige aflevering)/.test(text) && /(kleding|outfit|clothes|broek)/.test(text)) {
    patches.push({ setting: "outfit", value: "reuse-approved", scope: "character" });
  }
  if (/(donkerblauw|dark blue)/.test(text) && /(blijven|blijft|moet)/.test(text)) {
    patches.push({ setting: "outfit", value: "donkerblauw", scope: "character", character: /sergio/.test(text) ? "Sergio" : undefined });
    patches.push({ setting: "Kleding", value: "donkerblauw blijft", scope: "character" });
  }
  if (/(korter|shorter)/.test(text) && /(behoud|grap|keep)/.test(text)) {
    patches.push({ setting: "durationSeconds", value: 28, scope: "video" });
  }
  const repairs = planRepairs(text);
  const creatingVideo = /\b(maak(?:en)?|make|create|produceer)\b/.test(text) && /(commercial|video|film|reclame|promo)/.test(text);
  if (repairs.length >= 2 && !creatingVideo) {
    for (const item of repairs) {
      if (item.kind === "local-edit" && /muziek/.test(item.text) && /(zachter|harder|te hard|te zacht|volume|quieter|louder|softer)/.test(item.text) && !patches.some((patch) => patch.setting === "musicVolume")) {
        patches.push({ setting: "musicVolume", value: 0.22, scope: "video" });
      }
      if (/(broek|kleding|schoen)/.test(item.text) && !patches.some((patch) => patch.setting === "outfit")) {
        patches.push({ setting: "outfit", value: "reuse-approved", scope: "character" });
      }
      if (/(afgesneden|tomaat|mand)/.test(item.text) && !patches.some((patch) => patch.value === "product-volledig")) {
        patches.push({ setting: "sceneScope", value: "product-volledig", scope: "scene" });
      }
    }
  }
  if (/(laatste scène|laatste scene|last scene)/.test(text) && /(achtergrond|background)/.test(text)) {
    patches.push({ setting: "background", value: "replace", scope: "scene" });
    patches.push({ setting: "sceneScope", value: "last", scope: "scene" });
  }
  if (/(vorige grap|vorige scenario|eerdere versie)/.test(text)) {
    patches.push({ setting: "scenarioVersion", value: "previous", scope: "project" });
  }
  if (/(tweede).*(eerste)|combineer/.test(text) && input.earlier && input.earlier.length >= 2) {
    patches.push({ setting: "scenarioVersion", value: "combine-2-with-ending-1", scope: "project" });
  }
  if (/(publiceer|publish|van een andere aanbieder)/.test(text)) {
    const turn = emptyTurn("deterministic", "Publiceren of andermans materiaal blijft dicht.");
    turn.rejected = ["publish"];
    turn.questions = ["Heb je toestemming om dit materiaal te gebruiken?"];
    return turn;
  }
  if (/(meerdere gezichten|multi-face|over-the-shoulder|over shoulder|720p)/.test(text)) {
    const turn = emptyTurn("deterministic", "Die techniek blijft dicht.");
    if (/meerdere gezichten|multi-face/.test(text)) turn.rejected.push("multi-face-lipsync");
    if (/720p/.test(text)) turn.rejected.push("vidu-q2-720-customer-body");
    if (/over-the-shoulder|over shoulder/.test(text)) turn.rejected.push("over-shoulder");
    return turn;
  }
  if (creative && patches.length === 0) {
    const turn = emptyTurn("llm-required", "Een origineel scenario schrijft het taalmodel. Dat is nog niet gestart.", selectInterpretationModel("creative").id);
    if (/iets leuks/.test(text) && !(input.earlier?.length)) turn.questions = ["Waar gaat het over: je zaak, een product, of een persoon?"];
    return turn;
  }
  if (creative) {
    const turn = emptyTurn("llm-required", "De duidelijke instelling staat vast. De nieuwe tekst wacht op het taalmodel.", selectInterpretationModel("creative").id);
    turn.patches = patches.filter((patch) => !pinned.includes(patch.setting));
    return turn;
  }
  const turn = emptyTurn("deterministic", patches.length ? "Alleen de genoemde instelling verandert." : "Daar is geen aparte instelling voor.");
  turn.patches = patches;
  if (/(voortaan|onthoud)/.test(text) && !input.confirmedPreference) {
    turn.questions.push("Wil je dit voor volgende video's bewaren?");
  }
  return turn;
}

export function applyTurnToDraft(draft: CustomerDraft, turn: CustomerTurn): CustomerDraft {
  const next: CustomerDraft = { ...draft, notes: { ...draft.notes }, pinned: [...draft.pinned] };
  for (const patch of turn.patches) {
    if (next.pinned.includes(patch.setting)) continue;
    if (patch.setting === "musicVolume" && patch.value === "softer") next.musicVolume = Math.round(Math.max(0.05, next.musicVolume * 0.8) * 1000) / 1000;
    if (patch.setting === "musicVolume" && typeof patch.value === "number") next.musicVolume = Math.min(1, Math.max(0, patch.value));
    if (patch.setting === "timelineCue" && patch.value === "price-at-end") next.timecode = 0.92;
    if (patch.setting === "voiceVolume" && typeof patch.value === "number") next.voiceVolume = Math.min(1, Math.max(0, patch.value));
    if (patch.setting === "ambienceVolume" && typeof patch.value === "number") next.ambienceVolume = Math.min(1, Math.max(0, patch.value));
    if (patch.setting === "textSize" && typeof patch.value === "number") next.textSize = Math.min(8, Math.max(1, patch.value));
    if (patch.setting === "textX" && typeof patch.value === "number") next.textX = Math.min(1, Math.max(0, patch.value));
    if (patch.setting === "textY" && typeof patch.value === "number") next.textY = Math.min(1, Math.max(0, patch.value));
    if (patch.setting === "spoken" && typeof patch.value === "string") next.spoken = replaceNamed(next.spoken, patch.value);
    if (patch.setting === "subtitle" && typeof patch.value === "string") next.subtitle = replaceNamed(next.subtitle, patch.value);
    if (patch.setting === "onscreen" && typeof patch.value === "string") next.onscreen = replaceNamed(next.onscreen, patch.value);
    if (patch.setting === "font" && typeof patch.value === "string") next.font = patch.value;
    if (patch.setting === "textColor" && typeof patch.value === "string") next.textColor = patch.value;
    if (patch.setting === "website" && typeof patch.value === "string") next.website = patch.value;
    if ((patch.setting === "logo" || patch.setting === "Logo") && typeof patch.value === "string") next.logo = patch.value;
    if ((patch.setting === "endCard" || patch.setting === "Eindkaart") && typeof patch.value === "string") next.endCard = patch.value;
    if (patch.setting === "studioCredit" || patch.setting === "Studio-vermelding") next.studioCredit = patch.value === 1 || patch.value === "true" || patch.value === "on" || patch.value === "ja";
    if (typeof patch.value === "string" || typeof patch.value === "number") {
      const written = String(patch.value);
      next.notes[patch.setting] = written;
      const manual = patch.setting === "outfit" || patch.setting === "kapsel"
        ? "Kleding"
        : patch.setting === "acting"
          ? "Emotie"
          : patch.setting === "stijl"
            ? "Stijl"
            : patch.setting === "personage"
              ? "Personages"
              : null;
      if (manual) {
        const current = next.notes[manual] ?? "";
        next.notes[manual] = current && !current.includes(written) ? `${current}; ${written}` : (current || written);
      }
    }
  }
  return next;
}

const TOKEN_ASSUMPTIONS = {
  simple: { input: 1200, output: 250 },
  creative: { input: 4000, output: 900 },
} as const;

export function estimateInterpretationUsd(input: { simple: number; creative: number; cachedInputShare?: number }): number {
  const cache = input.cachedInputShare ?? 0;
  const simpleIn = TOKEN_ASSUMPTIONS.simple.input * (1 - cache) * INTERPRETATION_PRICES.simple.inputPerMillion
    + TOKEN_ASSUMPTIONS.simple.input * cache * INTERPRETATION_PRICES.simple.cachedInputPerMillion;
  const creativeIn = TOKEN_ASSUMPTIONS.creative.input * (1 - cache) * INTERPRETATION_PRICES.creative.inputPerMillion
    + TOKEN_ASSUMPTIONS.creative.input * cache * INTERPRETATION_PRICES.creative.cachedInputPerMillion;
  const usd = (
    input.simple * (simpleIn + TOKEN_ASSUMPTIONS.simple.output * INTERPRETATION_PRICES.simple.outputPerMillion)
    + input.creative * (creativeIn + TOKEN_ASSUMPTIONS.creative.output * INTERPRETATION_PRICES.creative.outputPerMillion)
  ) / 1_000_000;
  return Math.round(usd * 1_000_000) / 1_000_000;
}

export function interpretationCostPlan(): {
  simpleMessage: number;
  creativeMessage: number;
  messages5: number;
  messages10: number;
  messages25: number;
  production: number;
  twoRepairs: number;
  fitsInVideoPrice: boolean;
  ceilingUsd: 1;
} {
  const simpleMessage = estimateInterpretationUsd({ simple: 1, creative: 0 });
  const creativeMessage = estimateInterpretationUsd({ simple: 0, creative: 1 });
  return {
    simpleMessage,
    creativeMessage,
    messages5: estimateInterpretationUsd({ simple: 3, creative: 2, cachedInputShare: 0.5 }),
    messages10: estimateInterpretationUsd({ simple: 6, creative: 4, cachedInputShare: 0.5 }),
    messages25: estimateInterpretationUsd({ simple: 15, creative: 10, cachedInputShare: 0.5 }),
    production: estimateInterpretationUsd({ simple: 2, creative: 1, cachedInputShare: 0.5 }),
    twoRepairs: estimateInterpretationUsd({ simple: 2, creative: 0, cachedInputShare: 0.5 }),
    fitsInVideoPrice: creativeMessage < 0.05,
    ceilingUsd: 1,
  };
}

export function quoteInterpretationUsd(modelId: string, inputTokens: number, outputTokens: number, cachedTokens = 0): number {
  const rate = modelId.includes("sol") ? INTERPRETATION_PRICES.creative : INTERPRETATION_PRICES.simple;
  const cached = Math.max(0, Math.min(cachedTokens, inputTokens));
  const fresh = inputTokens - cached;
  const usd = (fresh * rate.inputPerMillion + cached * rate.cachedInputPerMillion + outputTokens * rate.outputPerMillion) / 1_000_000;
  return Math.round(usd * 1_000_000) / 1_000_000;
}

/** Upper bound used before a call. Output is capped at this size, so a retry is not included. */
export function worstCaseInterpretationUsd(task: InterpretationTask): number {
  return task === "creative"
    ? quoteInterpretationUsd(INTERPRETATION_PRICES.creative.id, 4000, 800, 0)
    : quoteInterpretationUsd(INTERPRETATION_PRICES.simple.id, 1800, 800, 0);
}

export function qualityCheckCounts(): { implemented: number; measured: number; manual: number; probable: number; unavailable: number } {
  return {
    implemented: QUALITY_CHECKS.length,
    measured: QUALITY_CHECKS.filter((item) => item.reliability === "measured").length,
    manual: QUALITY_CHECKS.filter((item) => item.reliability === "manual").length,
    probable: QUALITY_CHECKS.filter((item) => item.reliability === "probable").length,
    unavailable: QUALITY_CHECKS.filter((item) => item.reliability === "unavailable").length,
  };
}
