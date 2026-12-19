/**
 * References to earlier proposals.
 * A sentence only counts as a change after a stored proposal or setting is selected.
 * Preferences stay unconfirmed until the customer says so.
 */

import type { ProductionPatch, ScenarioDraft } from "@/lib/studio-2-customer-ai";
import { foldCustomerSpelling } from "@/lib/studio-2-intent-layers";
import { emptyBusinessProfile, type BusinessProfile } from "@/lib/studio-2-reuse";
import { emptySeriesMemory, type SeriesMemory } from "@/lib/studio-2-series";

export type ProposalId = "A" | "B" | "C" | "D" | "E" | "F";

export type StoredProposal = {
  id: ProposalId;
  title: string;
  lines: Array<{ speaker: string; text: string }>;
};

export type MemoryScope = "scene" | "production" | "series" | "character" | "customer";

export type StoredPreference = {
  key: string;
  value: string;
  scope: MemoryScope;
  character?: string;
  confirmed: boolean;
};

export type CustomerMemory = {
  proposals: StoredProposal[];
  selectedId: ProposalId | null;
  rejectedIds: ProposalId[];
  preferences: StoredPreference[];
  series: SeriesMemory;
  business: BusinessProfile | null;
  templateTitle: string | null;
};

export const STUDIO_CUSTOMER_MEMORY_KEY = "hc-studio-customer-memory";

export function parseCustomerMemory(raw: string | null): CustomerMemory {
  if (!raw) return emptyCustomerMemory();
  try {
    const parsed = JSON.parse(raw) as Partial<CustomerMemory>;
    return {
      proposals: Array.isArray(parsed.proposals) ? parsed.proposals.flatMap((item) => item && typeof item.id === "string" && typeof item.title === "string" ? [{ id: item.id, title: item.title, lines: Array.isArray(item.lines) ? item.lines.filter((line) => line && typeof line.speaker === "string" && typeof line.text === "string") : [] }] : []) : [],
      selectedId: parsed.selectedId ?? null,
      rejectedIds: Array.isArray(parsed.rejectedIds) ? parsed.rejectedIds : [],
      preferences: Array.isArray(parsed.preferences) ? parsed.preferences : [],
      series: { ...emptySeriesMemory(), ...(parsed.series ?? {}), characters: parsed.series?.characters ?? [], voices: parsed.series?.voices ?? [], rejected: parsed.series?.rejected ?? [], usedJokes: parsed.series?.usedJokes ?? [], nextLines: parsed.series?.nextLines ?? [] },
      business: parsed.business ? { ...emptyBusinessProfile(), ...parsed.business, brand: { ...emptyBusinessProfile().brand, ...(parsed.business.brand ?? {}) }, presentation: { ...emptyBusinessProfile().presentation, ...(parsed.business.presentation ?? {}) }, campaigns: Array.isArray(parsed.business.campaigns) ? parsed.business.campaigns : [] } : null,
      templateTitle: typeof parsed.templateTitle === "string" ? parsed.templateTitle : null,
    };
  } catch {
    return emptyCustomerMemory();
  }
}

export function emptyCustomerMemory(): CustomerMemory {
  return {
    proposals: [],
    selectedId: null,
    rejectedIds: [],
    preferences: [],
    series: emptySeriesMemory(),
    business: null,
    templateTitle: null,
  };
}

const IDS: ProposalId[] = ["A", "B", "C", "D", "E", "F"];

export function storeScenarios(memory: CustomerMemory, scenarios: ScenarioDraft[]): CustomerMemory {
  const next = IDS.slice(0, Math.min(IDS.length, scenarios.length)).map((id, index) => ({
    id,
    title: scenarios[index]?.title || `Voorstel ${id}`,
    lines: scenarios[index]?.lines ?? [],
  }));
  if (!next.length) return memory;
  return { ...memory, proposals: next, selectedId: memory.selectedId };
}

export type ReferenceResult = {
  applied: boolean;
  summary: string;
  question: string | null;
  patches: ProductionPatch[];
  selectedId: ProposalId | null;
  scope: MemoryScope;
  adviceOnly: boolean;
};

function proposal(memory: CustomerMemory, id: ProposalId | null): StoredProposal | null {
  return memory.proposals.find((item) => item.id === id) ?? null;
}

function result(partial: Partial<ReferenceResult> & Pick<ReferenceResult, "applied" | "summary">): ReferenceResult {
  return {
    question: null,
    patches: [],
    selectedId: null,
    scope: "production",
    adviceOnly: false,
    ...partial,
  };
}

export function isAdviceOnly(value: string): boolean {
  const text = foldCustomerSpelling(value);
  if (/(wat kost|hoeveel kost|kan dat ook goedkoper)/.test(text)) return true;
  const asks = /(goedkoper|hoe zou jij|wat zou leuk|ik weet nog niet|wat kunnen we doen|kunnen we hier een serie|heb je iets grappigers|te kinderachtig|niet bij mijn bedrijf|ondeugender)/.test(text);
  const orders = /\b(maak|zet|gebruik|verander|bewaar|bestel)\b/.test(text);
  return asks && !orders;
}

export function productionKind(value: string): "version" | "episode" | "campaign" | "new-project" | "alternative" {
  const text = foldCustomerSpelling(value);
  if (/(nieuwe serie|nieuwe campagne|campagne is klaar)/.test(text)) return "campaign";
  if (/(aflevering|vervolg|filmpjes over hetzelfde)/.test(text)) return "episode";
  if (/(nieuwe versie|zelfde video)/.test(text)) return "version";
  if (/(iets anders|ander onderwerp|andere ondernemer|volledig nieuw)/.test(text)) return "new-project";
  return "alternative";
}

export function resolveCustomerReference(value: string, memory: CustomerMemory): ReferenceResult {
  const text = foldCustomerSpelling(value);
  if (isAdviceOnly(text)) {
    return result({ applied: false, adviceOnly: true, summary: "Dit is een vraag. Het productieconcept blijft zoals het is." });
  }
  if (/(laatste wijziging ongedaan|maak .*ongedaan|undo)/.test(text)) {
    return result({
      applied: true,
      summary: "De laatste conceptwijziging is teruggedraaid. Opgeslagen productieversies blijven staan.",
      patches: [{ setting: "scenarioVersion", value: "undo-last-concept", scope: "project" }],
    });
  }
  if (/(zet de muziek .*terug|muziek terug)/.test(text)) {
    return result({
      applied: true,
      summary: "Het muziekvolume staat weer op de vorige stand.",
      patches: [{ setting: "musicVolume", value: 1, scope: "video" }],
    });
  }
  if (/(laat de rest|rest gewoon zoals|alleen dat laatste stukje|alleen het laatste stuk)/.test(text)) {
    return result({
      applied: true,
      scope: /stuk/.test(text) ? "scene" : "production",
      summary: /stuk/.test(text) ? "Alleen het laatste stuk verandert. De rest blijft." : "De overige instellingen blijven staan.",
      patches: [{ setting: "sceneScope", value: /stuk/.test(text) ? "last" : "keep-rest", scope: /stuk/.test(text) ? "scene" : "project" }],
    });
  }
  if (/(hier wat rustiger|in deze scène|in deze scene)/.test(text)) {
    return result({
      applied: true,
      scope: "scene",
      summary: "Dit geldt alleen voor deze scène.",
      patches: [{ setting: "acting", value: "rustiger in deze scène", scope: "scene" }],
    });
  }
  if (/(in deze video|deze productie)/.test(text) && /(stoerder|rustiger)/.test(text)) {
    return result({
      applied: true,
      scope: "production",
      summary: "Dit geldt voor de huidige productie, niet voor de hele serie.",
      patches: [{ setting: "acting", value: /stoerder/.test(text) ? "stoerder in deze productie" : "rustiger in deze productie", scope: "project" }],
    });
  }
  if (/(voortaan|altijd|onthoud)/.test(text)) {
    return result({
      applied: false,
      scope: "customer",
      summary: "Dit wordt pas bewaard nadat je bevestigt.",
      question: "Wil je dit als vaste voorkeur bewaren?",
    });
  }
  const count = memory.proposals.length;
  const pick = (id: ProposalId | null, summary: string): ReferenceResult => {
    const chosen = proposal(memory, id);
    if (!chosen) {
      return result({ applied: false, summary: "Er is nog geen voorstel om naar terug te gaan.", question: "Welk voorstel bedoel je?" });
    }
    return result({
      applied: true,
      selectedId: chosen.id,
      summary,
      patches: [
        { setting: "scenarioVersion", value: chosen.id, scope: "project" },
        { setting: "Scenario", value: chosen.lines.map((line) => `${line.speaker}: ${line.text}`).join(" | ") || chosen.title, scope: "project" },
      ],
    });
  };
  if (/(niet die .*daarvoor.*daarvoor|die daarvoor, die daarvoor)/.test(text)) {
    const id = count >= 3 ? memory.proposals[count - 3].id : null;
    return pick(id, id ? `Voorstel ${id} is gekozen. Het voorstel daar net voor is overgeslagen.` : "Er zijn nog geen drie voorstellen.");
  }
  if (/(vorige was leuker|die vorige|vorig voorstel|vorige grap|vorige scenario)/.test(text)) {
    const id = count >= 2 ? memory.proposals[count - 2].id : count === 1 ? memory.proposals[0].id : null;
    return pick(id, id ? `Voorstel ${id} is teruggezet.` : "Er is nog geen eerder voorstel.");
  }
  if (/(die eerste|doe die eerste|het eerste voorstel)/.test(text)) return pick(memory.proposals[0]?.id ?? null, "Het eerste voorstel is gekozen.");
  if (/(het laatste voorstel|laatste voorstel)/.test(text)) return pick(memory.proposals.at(-1)?.id ?? null, "Het laatste voorstel is gekozen.");
  const letter = text.match(/alternatief\s+([a-f])/);
  if (letter) return pick(letter[1].toUpperCase() as ProposalId, `Alternatief ${letter[1].toUpperCase()} is gekozen.`);
  const begin = text.match(/begin van (twee|drie|een|[123])/);
  const end = text.match(/einde van (twee|drie|een|[123])/);
  if (begin && end) {
    const index = (word: string) => word === "een" || word === "1" ? 0 : word === "twee" || word === "2" ? 1 : 2;
    const first = memory.proposals[index(begin[1])];
    const last = memory.proposals[index(end[1])];
    if (!first || !last) return result({ applied: false, summary: "Die twee voorstellen staan er nog niet allebei.", question: "Welke twee voorstellen moet ik combineren?" });
    return result({
      applied: true,
      selectedId: first.id,
      summary: `Het begin van ${first.id} en het einde van ${last.id} zijn gecombineerd.`,
      patches: [{ setting: "scenarioVersion", value: `begin-${first.id}-einde-${last.id}`, scope: "project" }],
    });
  }
  if (/(dezelfde dame|dezelfde personage|zoals vorige keer)/.test(text)) {
    return result({
      applied: Boolean(memory.series.characters.length),
      scope: "series",
      summary: memory.series.characters.length ? "Het personage uit de vorige aflevering wordt hergebruikt." : "Er is nog geen eerder personage in deze serie.",
      question: memory.series.characters.length ? null : "Welk personage uit een eerdere aflevering bedoel je?",
      patches: memory.series.characters.length ? [{ setting: "Personages", value: memory.series.characters.join(", "), scope: "project" }] : [],
    });
  }
  if (/(kleding zoals|outfit zoals)/.test(text) && /(eerste aflevering|vorige aflevering)/.test(text)) {
    return result({
      applied: true,
      scope: "series",
      summary: "De kleding uit de eerste aflevering blijft de kleding.",
      patches: [{ setting: "outfit", value: "series-episode-1", scope: "project" }],
    });
  }
  return result({ applied: false, summary: "Geen eerdere versie herkend." });
}

export function confirmPreference(memory: CustomerMemory, key: string, value: string, scope: MemoryScope, character?: string): CustomerMemory {
  const preferences = memory.preferences.filter((item) => !(item.key === key && item.scope === scope && item.character === character));
  preferences.push({ key, value, scope, character, confirmed: true });
  return { ...memory, preferences };
}

export function removePreference(memory: CustomerMemory, key: string): CustomerMemory {
  return { ...memory, preferences: memory.preferences.filter((item) => item.key !== key) };
}

export function memorySummary(memory: CustomerMemory): string {
  const proposals = memory.proposals.map((item) => `${item.id}: ${item.title}`).join("; ");
  const selected = memory.selectedId ? `Gekozen: ${memory.selectedId}.` : "";
  const series = memory.series.episode ? `Aflevering ${memory.series.episode}.` : "";
  const people = memory.series.characters.length ? `Personages: ${memory.series.characters.join(", ")}.` : "";
  const place = memory.series.place ? `Locatie: ${memory.series.place}.` : "";
  const music = memory.series.music ? `Muziek: ${memory.series.music}.` : "";
  const rejected = memory.series.rejected.length ? `Niet gebruiken: ${memory.series.rejected.join(", ")}.` : "";
  return [proposals && `Voorstellen ${proposals}.`, selected, series, people, place, music, rejected].filter(Boolean).join(" ");
}

export type ComicMechanism = "scale-reveal" | "misunderstanding" | "dry" | "interruption" | "contrast" | "callback" | "visual" | "escalation" | "irony" | "situation" | "unknown";

export function comicMechanism(scenario: ScenarioDraft): ComicMechanism {
  const text = `${scenario.title} ${scenario.lines.map((line) => `${line.speaker} ${line.text}`).join(" ")}`.toLocaleLowerCase("nl");
  if (/(groot|zwaar|bus|schutting|tillen|klein|kopje|bonnetje|naast je)/.test(text) && /(boom|boomp)/.test(text)) return "scale-reveal";
  if (/(bedoel|versta|dacht dat|misverstand|op gevoel)/.test(text)) return "misunderstanding";
  if (/(droog|zwijgt|kijkt alleen|recensie|sollicitat)/.test(text)) return "dry";
  if (/(onderbreekt|onderbreking|wacht even|wekker|rookmelder|trring|piep)/.test(text)) return "interruption";
  if (/(gisteren|vorige keer|aflevering)/.test(text)) return "callback";
  if (/(valt|struikelt|strik|laat .* vallen|kraak|geluid)/.test(text)) return "visual";
  if (/(tijd nodig|tijdsprong|ineens)/.test(text)) return "escalation";
  return "unknown";
}

export function scenariosVary(scenarios: ScenarioDraft[]): { distinct: boolean; mechanisms: ComicMechanism[] } {
  const mechanisms = scenarios.map(comicMechanism);
  const known = new Set(mechanisms.filter((item) => item !== "unknown"));
  return { distinct: scenarios.length >= 2 && known.size >= Math.min(3, scenarios.length), mechanisms };
}

export type RepairClass = "provider-fault" | "studio-fault" | "instruction-miss" | "new-wish" | "local-edit" | "new-generation";

export type RepairItem = {
  text: string;
  kind: RepairClass;
  action: string;
  reuse: boolean;
};

export function planRepairs(value: string): RepairItem[] {
  const text = foldCustomerSpelling(value);
  const parts = text.split(/,| en /).map((part) => part.trim()).filter(Boolean);
  return parts.map((part) => {
    if (/(muziek|volume|te hard|te zacht)/.test(part)) return { text: part, kind: "local-edit", action: "Lokale mix. Geen nieuwe generatie.", reuse: true };
    if (/(ondertitel|tekst in beeld)/.test(part)) return { text: part, kind: "local-edit", action: "Tekst op de tijdlijn aanpassen.", reuse: true };
    if (/(broek|kleding|schoen)/.test(part)) return { text: part, kind: "instruction-miss", action: "Goedgekeurde kledingreferentie hergebruiken.", reuse: true };
    if (/(afgesneden|tomaat|mand|product)/.test(part)) return { text: part, kind: "studio-fault", action: "Eén nieuwe plaat als er geen bruikbaar beeld is. Eerst het bestaande beeld bekijken.", reuse: true };
    if (/(mond|lipsync)/.test(part)) return { text: part, kind: "new-generation", action: "Alleen een nieuwe lipsync, niet de hele film.", reuse: true };
    if (/(nieuwe grap|iets anders|andere einde)/.test(part)) return { text: part, kind: "new-wish", action: "Nieuwe wens. Eerst een voorstel, geen generatie.", reuse: false };
    return { text: part, kind: "studio-fault", action: "Eerst kijken of bestaand materiaal voldoet.", reuse: true };
  });
}
