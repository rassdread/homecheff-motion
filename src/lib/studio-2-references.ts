/**
 * Reference selection and missing-part detection.
 * Records point at existing files. They do not copy bytes into a customer quota.
 * Nothing here calls a provider.
 */

export type ReferenceStatus =
  | "AVAILABLE_APPROVED"
  | "AVAILABLE_NEEDS_PROCESSING"
  | "AVAILABLE_NEEDS_REVIEW"
  | "AVAILABLE_RESTRICTED"
  | "MISSING"
  | "GENERATION_REQUIRED"
  | "CUSTOMER_UPLOAD_REQUIRED"
  | "REUSE_NOT_ALLOWED";

export type ReferenceRecord = {
  assetId: string;
  ownerId: string;
  projectId: string | null;
  assetType: "character" | "object" | "location" | "brand" | "audio" | "scene";
  identityId: string | null;
  previewUrl: string | null;
  sourceFile: string | null;
  contentHash: string | null;
  approvalStatus: "approved" | "partial" | "rejected" | "technical";
  allowedUsage: string[];
  commercialUsage: "project-only" | "owner-library" | "none";
  reusable: boolean;
  status: ReferenceStatus;
  note: string;
};

export type ReferenceNeed = {
  identityId: string;
  assetType: ReferenceRecord["assetType"];
  copies: number;
  identical: boolean;
};

const REMOVAL = [
  {
    id: "bria-rmbg3",
    usdPerImage: 0.018,
    source: "https://remove-bg.bria.ai/api",
    note: "Bria noemt RMBG 3.0 voor haar, vacht en fijne randen. Niet door ons getest.",
  },
  {
    id: "photoroom-basic",
    usdPerImage: 0.02,
    source: "https://docs.photoroom.com/remove-background-api-basic-plan/pricing",
    note: "Officiële Basic-prijs voor alleen achtergrondverwijdering.",
  },
] as const;

/** Dedicated cutter. Cheaper than a Gemini segmentation, and it does not redraw a real product. */
export const RECOMMENDED_REMOVAL = REMOVAL[0];

export const GEMINI_SEGMENTATION = {
  id: "gemini-nano-banana-3",
  outputUsd1k: 0.0336,
  source: "https://ai.google.dev/gemini-api/docs/image-generation",
  note: "De officiële gids beschrijft objectsegmentatie naar een transparante PNG, met haar, vacht, blad en glas. Invoer en thinking blijven onbekend tot een gemeten aanvraag. Niet uitgevoerd.",
} as const;

export function removalRoutes() {
  return REMOVAL.map((item) => ({ ...item, tested: false as const, sends: false as const }));
}

export function selectReferences(input: {
  ownerId: string;
  needs: ReferenceNeed[];
  library: ReferenceRecord[];
}): { chosen: ReferenceRecord[]; missing: ReferenceNeed[]; newGenerations: number } {
  const chosen: ReferenceRecord[] = [];
  const missing: ReferenceNeed[] = [];
  let newGenerations = 0;
  for (const need of input.needs) {
    const own = input.library.filter((item) => item.ownerId === input.ownerId && item.identityId === need.identityId && item.assetType === need.assetType);
    const approved = own.find((item) => item.approvalStatus === "approved" && item.reusable && item.commercialUsage !== "none");
    if (approved && (need.identical || need.copies === 1)) {
      chosen.push(approved);
      continue;
    }
    const partial = own.find((item) => item.approvalStatus === "partial" && item.allowedUsage.includes(need.assetType));
    if (partial) {
      chosen.push(partial);
      continue;
    }
    missing.push(need);
    newGenerations += need.identical ? 1 : need.copies;
  }
  return { chosen, missing, newGenerations };
}

export function sameFile(left: ReferenceRecord, right: ReferenceRecord): boolean {
  return left.contentHash != null && left.contentHash === right.contentHash;
}

export type ProductionRoute = "local" | "reference-generation" | "hybrid";

export function chooseProductionRoute(input: {
  exactCount: boolean;
  approvedCutouts: boolean;
  missingParts: number;
  poseAvailable: boolean;
  previousFullSceneFailed: boolean;
}): { route: ProductionRoute; send: false; reason: string } {
  if (input.approvedCutouts && input.missingParts === 0) {
    return { route: "local", send: false, reason: "De vrijstaande onderdelen zijn goedgekeurd. Studio plaatst ze zelf." };
  }
  if (input.exactCount || input.previousFullSceneFailed) {
    return { route: "hybrid", send: false, reason: "Ontbrekende onderdelen worden apart gemaakt. Het aantal blijft daarna lokaal beheerd." };
  }
  if (!input.poseAvailable) {
    return { route: "reference-generation", send: false, reason: "De houding ontbreekt. Die wordt als één variant gemaakt, niet als vijf extra objecten." };
  }
  return { route: "hybrid", send: false, reason: "Een deel bestaat al en een deel ontbreekt." };
}

export function customerReferenceBrief(input: { reuse: string[]; create: string[]; removalCount: number }): string {
  const reuse = input.reuse.length ? `Ik gebruik ${input.reuse.join(", ")}.` : "Er is nog niets bruikbaars om te hergebruiken.";
  const create = input.create.length ? `Nog nodig: ${input.create.join(", ")}.` : "Er hoeft niets nieuws gemaakt te worden.";
  const removal = input.removalCount > 0 ? ` ${input.removalCount} bestaande beelden moeten nog worden vrijgemaakt.` : "";
  return `${reuse} ${create}${removal} Er is nog niets besteld.`;
}

export function affectedOutputs(change: "price" | "music" | "spoken-line" | "object-move" | "character"): string[] {
  if (change === "price") return ["tekstlaag", "gesproken prijs"];
  if (change === "music") return ["audiomix"];
  if (change === "spoken-line") return ["stemregel", "timing", "lipsync"];
  if (change === "object-move") return ["scènecompositie", "afhankelijke beweging"];
  return ["scènes met dit personage", "gekoppelde spraak", "gekoppelde beweging"];
}

export const LAMP_REFERENCES: ReferenceRecord[] = [
  {
    assetId: "garden-stitch",
    ownerId: "local-steve",
    projectId: "local-episode-onder-de-lampen",
    assetType: "location",
    identityId: "tuin",
    previewUrl: "/api/studio/gemini-opening?file=references/garden-environment.jpg",
    sourceFile: "phase-51f26-garden/references/garden-environment.jpg",
    contentHash: null,
    approvalStatus: "partial",
    allowedUsage: ["licht", "schutting", "gras", "hortensia"],
    commercialUsage: "project-only",
    reusable: false,
    status: "AVAILABLE_NEEDS_PROCESSING",
    note: "Bestaande tuinfragmenten zonder wietplanten. Het is een brede collage, geen volledige 9:16-tuin.",
  },
  {
    assetId: "rasta-master",
    ownerId: "local-steve",
    projectId: "local-episode-onder-de-lampen",
    assetType: "character",
    identityId: "rasta",
    previewUrl: "/api/studio/gemini-opening?file=references/rasta-identity.jpg",
    sourceFile: "phase-51f26-garden/references/rasta-identity.jpg",
    contentHash: null,
    approvalStatus: "approved",
    allowedUsage: ["identiteit", "kleding", "haar"],
    commercialUsage: "owner-library",
    reusable: true,
    status: "AVAILABLE_NEEDS_PROCESSING",
    note: "Volledige master met studiogrijze achtergrond en een duim. Niet vrijstaand.",
  },
  {
    assetId: "rasta-watering-frame",
    ownerId: "local-steve",
    projectId: "local-episode-onder-de-lampen",
    assetType: "character",
    identityId: "rasta-water",
    previewUrl: "/api/studio/gemini-opening?file=scene.png",
    sourceFile: "phase-51f26-garden/scene.png",
    contentHash: null,
    approvalStatus: "partial",
    allowedUsage: ["houding"],
    commercialUsage: "project-only",
    reusable: false,
    status: "AVAILABLE_NEEDS_REVIEW",
    note: "De gieterhouding staat in de laatste Gemini-foto. De planten en de tuin eromheen zijn afgekeurd. Lokaal vrijmaken sneed eerder een schoen weg.",
  },
  {
    assetId: "cheff-master",
    ownerId: "local-steve",
    projectId: "local-episode-onder-de-lampen",
    assetType: "character",
    identityId: "cheff",
    previewUrl: "/api/studio/gemini-opening?file=references/cheff-identity.jpg",
    sourceFile: "phase-51f26-garden/references/cheff-identity.jpg",
    contentHash: null,
    approvalStatus: "approved",
    allowedUsage: ["identiteit", "kleding"],
    commercialUsage: "owner-library",
    reusable: true,
    status: "AVAILABLE_NEEDS_PROCESSING",
    note: "Volledige originele CHEFF. Studiogrijze achtergrond. Het schort toont gedrukte woorden.",
  },
  {
    assetId: "rejected-plant-layer",
    ownerId: "local-steve",
    projectId: "local-episode-onder-de-lampen",
    assetType: "object",
    identityId: "plant",
    previewUrl: "/api/studio/gemini-plant?file=raw.png",
    sourceFile: "phase-51f24-plants/raw.png",
    contentHash: null,
    approvalStatus: "rejected",
    allowedUsage: [],
    commercialUsage: "none",
    reusable: false,
    status: "REUSE_NOT_ALLOWED",
    note: "Afgekeurde plantenlaag. Niet opnieuw selecteren.",
  },
];

export function lampReferencePlan() {
  const selection = selectReferences({
    ownerId: "local-steve",
    library: LAMP_REFERENCES,
    needs: [
      { identityId: "tuin", assetType: "location", copies: 1, identical: true },
      { identityId: "rasta", assetType: "character", copies: 1, identical: true },
      { identityId: "cheff", assetType: "character", copies: 1, identical: true },
      { identityId: "plant", assetType: "object", copies: 5, identical: true },
    ],
  });
  const route = chooseProductionRoute({
    exactCount: true,
    approvedCutouts: false,
    missingParts: 2,
    poseAvailable: false,
    previousFullSceneFailed: true,
  });
  return {
    selection,
    route,
    brief: customerReferenceBrief({
      reuse: ["Rasta", "CHEFF"],
      create: ["één volledige tuin", "één plant"],
      removalCount: 3,
    }),
    removalUsd: 3 * RECOMMENDED_REMOVAL.usdPerImage,
    segmentationOutputFloorUsd: 3 * GEMINI_SEGMENTATION.outputUsd1k,
    newImageRequests: selection.newGenerations,
    preparedRequests: selection.newGenerations + 3,
  };
}

export type GenericScenario = {
  id: string;
  ownerId: string;
  sentence: string;
  identityId: string;
  copies: number;
};

export const GENERIC_SCENARIOS: GenericScenario[] = [
  { id: "bakkerij", ownerId: "klant-bakkerij", sentence: "Zet drie dezelfde taarten op tafel en laat de bakker alleen de middelste presenteren.", identityId: "taart", copies: 3 },
  { id: "kapsalon", ownerId: "klant-kapsalon", sentence: "Zet vier stoelen in mijn salon en laat de kapper bij de voorste stoel staan.", identityId: "stoel", copies: 4 },
  { id: "autobedrijf", ownerId: "klant-garage", sentence: "Zet twee auto's voor mijn garage en laat de eigenaar naast de zwarte auto staan.", identityId: "auto", copies: 2 },
  { id: "restaurant", ownerId: "klant-restaurant", sentence: "Zet vier dezelfde gerechten op tafel en laat de kok ernaast staan.", identityId: "gerecht", copies: 4 },
  { id: "product", ownerId: "klant-product", sentence: "Gebruik mijn echte productfoto en zet vijf exemplaren op een mooie houten tafel.", identityId: "exemplaar", copies: 5 },
];

export function planGenericScenario(scenario: GenericScenario, library: ReferenceRecord[]) {
  const selection = selectReferences({
    ownerId: scenario.ownerId,
    library,
    needs: [{ identityId: scenario.identityId, assetType: "object", copies: scenario.copies, identical: true }],
  });
  const foreign = library.filter((item) => item.ownerId !== scenario.ownerId);
  const leaked = selection.chosen.some((item) => item.ownerId !== scenario.ownerId);
  return { selection, foreignHidden: foreign.length, leaked, newGenerations: selection.newGenerations };
}
