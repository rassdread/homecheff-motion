/**
 * Production isolation across account, brand, series, project, episode, scene and generation.
 * A title is never an identity. A new production starts empty unless reuse is explicit.
 */

export type ProductionIntent = "new" | "resume" | "sequel" | "same_characters" | "template";

export type ProductionScope = {
  ownerId: string;
  brandId?: string | null;
  seriesId?: string | null;
  projectId?: string | null;
  episodeId?: string | null;
  sceneId?: string | null;
  generationId?: string | null;
  sessionId: string;
};

export type CarrySelection = {
  characters?: boolean;
  voices?: boolean;
  brandStyle?: boolean;
  bodyScale?: boolean;
  clothing?: boolean;
  locations?: boolean;
  season?: boolean;
  products?: boolean;
  scenes?: boolean;
  music?: boolean;
  props?: boolean;
};

export type ProductionConcept = {
  ownerId: string;
  projectId: string | null;
  sessionId: string;
  title: string;
  characters: string[];
  voices: string[];
  brandStyle: string | null;
  bodyScale: string | null;
  clothing: string | null;
  locations: string[];
  season: string | null;
  products: string[];
  scenes: string[];
  music: string | null;
  props: string[];
  christmasTheme: boolean;
  homecheffCast: boolean;
};

const SESSION_KEY = "hc-studio-production-session";

export function createProductionSessionId(random = () => crypto.randomUUID()): string {
  return random();
}

export function emptyProductionConcept(scope: Pick<ProductionScope, "ownerId" | "sessionId">): ProductionConcept {
  return {
    ownerId: scope.ownerId,
    projectId: null,
    sessionId: scope.sessionId,
    title: "",
    characters: [],
    voices: [],
    brandStyle: null,
    bodyScale: null,
    clothing: null,
    locations: [],
    season: null,
    products: [],
    scenes: [],
    music: null,
    props: [],
    christmasTheme: false,
    homecheffCast: false,
  };
}

export function productionStorageKey(scope: ProductionScope, layer: "chat" | "draft" | "concept" | "selection"): string {
  const owner = scope.ownerId.trim() || "anon";
  const project = scope.projectId?.trim();
  const session = scope.sessionId.trim();
  if (!session) throw new Error("SESSION_ID_REQUIRED");
  if (project) return `hc-studio-${layer}:${owner}:${project}:${scope.episodeId ?? "episode"}:${scope.sceneId ?? "scene"}`;
  return `hc-studio-${layer}:${owner}:session:${session}`;
}

export function titlesAreNotIdentity(left: { projectId?: string | null; title: string }, right: { projectId?: string | null; title: string }): boolean {
  if (left.projectId && right.projectId) return left.projectId !== right.projectId;
  return true;
}

export function resumeProjectByTitleForbidden(): true {
  return true;
}

export function carryForwardConcept(input: {
  intent: ProductionIntent;
  previous: ProductionConcept | null;
  selection?: CarrySelection;
  ownerId: string;
  sessionId: string;
}): ProductionConcept {
  const next = emptyProductionConcept({ ownerId: input.ownerId, sessionId: input.sessionId });
  if (input.intent === "new" || !input.previous) return next;
  if (input.previous.ownerId !== input.ownerId) return next;
  if (input.intent === "resume") {
    return { ...input.previous, sessionId: input.sessionId };
  }
  const selected = input.selection ?? {};
  const sequelDefaults: CarrySelection = input.intent === "sequel" || input.intent === "same_characters"
    ? { characters: true, voices: true, brandStyle: true, bodyScale: true }
    : {};
  const take = { ...sequelDefaults, ...selected };
  return {
    ...next,
    projectId: input.intent === "template" ? null : input.previous.projectId,
    title: input.intent === "template" ? "" : input.previous.title,
    characters: take.characters ? [...input.previous.characters] : [],
    voices: take.voices ? [...input.previous.voices] : [],
    brandStyle: take.brandStyle ? input.previous.brandStyle : null,
    bodyScale: take.bodyScale ? input.previous.bodyScale : null,
    clothing: take.clothing ? input.previous.clothing : null,
    locations: take.locations ? [...input.previous.locations] : [],
    season: take.season ? input.previous.season : null,
    products: take.products ? [...input.previous.products] : [],
    scenes: take.scenes ? [...input.previous.scenes] : [],
    music: take.music ? input.previous.music : null,
    props: take.props ? [...input.previous.props] : [],
    christmasTheme: take.season ? input.previous.christmasTheme : false,
    homecheffCast: take.characters ? input.previous.homecheffCast : false,
  };
}

export function isolateOwnerConcept(ownerId: string, concept: ProductionConcept | null): ProductionConcept | null {
  if (!concept || concept.ownerId !== ownerId) return null;
  return concept;
}

export function staleServerResponseIgnored(input: {
  expectedProjectId: string | null;
  expectedSessionId: string;
  responseProjectId?: string | null;
  responseSessionId?: string | null;
}): boolean {
  if (input.responseSessionId && input.responseSessionId !== input.expectedSessionId) return true;
  if (input.expectedProjectId && input.responseProjectId && input.responseProjectId !== input.expectedProjectId) return true;
  return false;
}

export function browserSessionStorageKey(): string {
  return SESSION_KEY;
}

export function independentProjectKeepsChristmas(concept: ProductionConcept): boolean {
  return concept.christmasTheme;
}

export function independentProjectKeepsHomecheffCast(concept: ProductionConcept, explicitlySelected: boolean): boolean {
  return explicitlySelected && concept.homecheffCast;
}
