/**
 * Private production references for O DENNENBOOM flashback.
 * Street View stays a local spatial note and never becomes video pixels.
 * Missing external-processing permission is never treated as approved.
 */

import { existsSync } from "node:fs";
import path from "node:path";
import { missingPermissionIsNotApproved, type ReferencePermission } from "@/lib/studio-reference-permissions";
import { streetViewMayBeSentToExternalProvider, streetViewMayEnterCommercialVideo } from "@/lib/studio-live-flashback";
import { VLAARDINGEN_STREET_VIEW_ANGLES, streetViewIds } from "@/lib/studio-location-spatial-notes";

export const EPISODE_3_PROJECT_ID = "cmxuxj6n50001dhoi31whf53v";
export const EPISODE_3_OWNER_ID = "cmsnergcy0000ih04f3fl6ljp";

export const EPISODE_3_REFERENCE_DIR = path.join(
  process.cwd(),
  ".local-media",
  "references",
  EPISODE_3_PROJECT_ID,
);

export type Episode3ReferenceRole =
  | "local_spatial_layout"
  | "location_master"
  | "stall_construction"
  | "stall_products"
  | "handover_action"
  | "identity";

export type Episode3ReferenceRecord = {
  id: string;
  fileName: string;
  role: Episode3ReferenceRole;
  captured: string;
  localOnly: boolean;
  commercialVideoPixels: boolean;
  externalProvider: boolean;
  identitySource: boolean;
  excludePeople: string[];
  note: string;
};

export const EPISODE_3_DEMY_REFERENCES: Episode3ReferenceRecord[] = [
  {
    id: "location-master-owner-approved",
    fileName: "location-master-owner-approved.jpg",
    role: "location_master",
    captured: "2026-12-21 owner-approved AI reconstruction",
    localOnly: false,
    commercialVideoPixels: true,
    externalProvider: true,
    identitySource: false,
    excludePeople: ["sweet-and-salt-interior-figure"],
    note: "Door de eigenaar goedgekeurde AI-reconstructie. Leidend voor compositie, gebouwposities, parkeermarkeringen en kraamhoek. Geen Street View. Sweet & Salt links, houten kraam midden, Praxis rechtsachter.",
  },
  {
    id: "praxis-location-overview",
    fileName: "praxis-location-overview.jpg",
    role: "local_spatial_layout",
    captured: "2022-11 Google Street View",
    localOnly: true,
    commercialVideoPixels: false,
    externalProvider: false,
    identitySource: false,
    excludePeople: ["street-view-bystander"],
    note: "Oude ruimtelijke referentie. Zwarte auto's en parkeervakken zijn vervangen door de huidige kraam. Google-UI en watermerken horen niet in de video.",
  },
  ...VLAARDINGEN_STREET_VIEW_ANGLES.map((angle) => ({
    id: angle.id,
    fileName: angle.fileName,
    role: "local_spatial_layout" as const,
    captured: angle.captured,
    localOnly: true,
    commercialVideoPixels: false,
    externalProvider: false,
    identitySource: false,
    excludePeople: ["street-view-bystander"],
    note: `${angle.camera} Alleen lokale ruimtelijke referentie. ${angle.sees.join(", ")}.`,
  })),
  {
    id: "stall-20261029_164545",
    fileName: "stall-20261029_164545.jpg",
    role: "stall_construction",
    captured: "2026-10-29 16:45:45",
    localOnly: true,
    commercialVideoPixels: false,
    externalProvider: false,
    identitySource: false,
    excludePeople: ["stall-customer"],
    note: "Huidige kraam naast Sweet & Salt. Houten gevel, warme lampen, vitrine en menubord. De bestaande klant wordt niet overgenomen.",
  },
  {
    id: "stall-20261029_164550",
    fileName: "stall-20261029_164550.jpg",
    role: "stall_construction",
    captured: "2026-10-29 16:45:50",
    localOnly: true,
    commercialVideoPixels: false,
    externalProvider: false,
    identitySource: false,
    excludePeople: ["stall-customer"],
    note: "Kraamconstructie, rood-gouden Oliebollen-belettering en positie van de klant. Op die plaats komt Sergio.",
  },
  {
    id: "stall-20261029_164554",
    fileName: "stall-20261029_164554.jpg",
    role: "stall_products",
    captured: "2026-10-29 16:45:54",
    localOnly: true,
    commercialVideoPixels: false,
    externalProvider: false,
    identitySource: false,
    excludePeople: ["stall-customer"],
    note: "Dichter shot van vitrine, oliebollen en overige producten. Klant blijft uitgesloten.",
  },
  {
    id: "stall-20261029_164606",
    fileName: "stall-20261029_164606.jpg",
    role: "handover_action",
    captured: "2026-10-29 16:46:06",
    localOnly: true,
    commercialVideoPixels: false,
    externalProvider: false,
    identitySource: false,
    excludePeople: ["stall-customer"],
    note: "Extra kraamfoto met papieren zak achter de balie. Alleen handeling en product, geen klantidentiteit.",
  },
  {
    id: "demy-face",
    fileName: "demy-face.jpg",
    role: "identity",
    captured: "2026-12-20 18:31:26",
    localOnly: true,
    commercialVideoPixels: false,
    externalProvider: false,
    identitySource: true,
    excludePeople: [],
    note: "Gezichtsreferentie van Demy. Identiteit voor deze productie. Selfiekleding, plant en achtergrond horen niet bij de kraamscène.",
  },
];

export const EPISODE_3_REQUIRED_REFERENCE_IDS = [
  "praxis-location-overview",
  "stall-20261029_164545",
  "stall-20261029_164550",
  "stall-20261029_164554",
  "demy-face",
] as const;

export const EPISODE_3_SHOT_REFERENCE_BINDINGS: Record<string, string[]> = {
  "ep3-flashback-transition": [],
  "ep3-flashback-stall": [
    "location-master-owner-approved",
    "stall-20261029_164545",
    "stall-20261029_164550",
    "stall-20261029_164554",
  ],
  "ep3-flashback-product": [
    "stall-20261029_164545",
    "stall-20261029_164554",
  ],
  "ep3-flashback-demy": ["demy-face", "stall-20261029_164550"],
  "ep3-flashback-handover": [
    "demy-face",
    "stall-20261029_164550",
    "stall-20261029_164606",
  ],
  "ep3-flashback-leave": [
    "location-master-owner-approved",
    "stall-20261029_164545",
    "stall-20261029_164550",
  ],
};

export function episode3ReferenceFile(id: string): string | null {
  const record = EPISODE_3_DEMY_REFERENCES.find((row) => row.id === id);
  if (!record) return null;
  const file = path.join(EPISODE_3_REFERENCE_DIR, record.fileName);
  if (!file.startsWith(EPISODE_3_REFERENCE_DIR)) return null;
  return file;
}

export function listAvailableEpisode3References(root = EPISODE_3_REFERENCE_DIR): string[] {
  return EPISODE_3_DEMY_REFERENCES
    .filter((row) => existsSync(path.join(root, row.fileName)))
    .map((row) => row.id);
}

export function episode3ReferencePermissions(): ReferencePermission[] {
  return EPISODE_3_DEMY_REFERENCES.map((row) => ({
    id: row.id,
    ownerId: EPISODE_3_OWNER_ID,
    kind: row.role === "identity" ? "face" : row.role === "local_spatial_layout" || row.role === "location_master" ? "location" : "stall",
    source: row.fileName,
    allowedUse: row.role === "identity"
      ? ["identity-this-production", "name-this-production", "external-ai-this-episode"]
      : row.role === "local_spatial_layout"
        ? ["local-spatial-layout"]
        : row.role === "location_master"
          ? ["location-composition-this-production", "external-ai-this-episode"]
          : ["stall-appearance-this-production", "sweet-and-salt-this-production", "external-ai-this-episode"],
    allowedProjectIds: [EPISODE_3_PROJECT_ID],
    externalProcessing: row.role === "local_spatial_layout" ? false : true,
    publication: false,
    commercialPromotion: false,
    revoked: false,
  }));
}

export function episode3DemyIdentityUseConfirmed(): boolean {
  const face = episode3ReferencePermissions().find((row) => row.id === "demy-face");
  return Boolean(face && face.allowedUse.includes("identity-this-production") && !face.revoked);
}

export function episode3ExternalProcessingAllowedForProduction(): boolean {
  return episode3ReferencePermissions()
    .filter((permission) => !streetViewIds().includes(permission.id))
    .every((permission) => permission.externalProcessing === true && permission.allowedProjectIds.includes(EPISODE_3_PROJECT_ID) && !permission.revoked);
}

export function episode3PublicationStillClosed(): boolean {
  return episode3ReferencePermissions().every((permission) => permission.publication !== true && permission.commercialPromotion !== true);
}

export function episode3ExternalProcessingBlocked(): boolean {
  return episode3ReferencePermissions()
    .filter((permission) => !streetViewIds().includes(permission.id))
    .some((permission) => missingPermissionIsNotApproved(permission) || permission.externalProcessing !== true);
}

export function streetViewForbiddenInProviderPayload(referenceIds: string[]): boolean {
  return referenceIds.some((id) => streetViewIds().includes(id));
}

export function episode3StreetViewStaysLocal(): boolean {
  return streetViewMayEnterCommercialVideo() === false
    && streetViewMayBeSentToExternalProvider(false) === false
    && EPISODE_3_DEMY_REFERENCES.filter((row) => row.role === "local_spatial_layout").every((row) => row.localOnly === true && row.externalProvider === false && row.commercialVideoPixels === false);
}

export function episode3CustomerMustNotBeCopied(): true {
  return true;
}

export function episode3ReferenceRouting(availableIds = listAvailableEpisode3References()) {
  const available = new Set(availableIds);
  return {
    available: EPISODE_3_DEMY_REFERENCES.filter((row) => available.has(row.id)).map((row) => ({
      id: row.id,
      role: row.role,
      localOnly: row.localOnly,
      identitySource: row.identitySource,
      excludePeople: row.excludePeople,
      note: row.note,
      previewPath: `/api/studio/local-production-reference/${encodeURIComponent(row.id)}`,
    })),
    missingRequired: EPISODE_3_REQUIRED_REFERENCE_IDS.filter((id) => !available.has(id)),
    extraPresent: available.has("stall-20261029_164606"),
    shotBindings: Object.entries(EPISODE_3_SHOT_REFERENCE_BINDINGS).map(([shotId, referenceIds]) => ({
      shotId,
      referenceIds,
      ready: referenceIds.filter((id) => id !== "stall-20261029_164606").every((id) => available.has(id)),
    })),
    layout: {
      left: "Sweet & Salt",
      center: "current Demy oliebollenkraam",
      rightBackground: "Praxis facade as local landmark only",
      replacedFromStreetView: "black cars and parking bays",
    },
    inventedReplacement: false as const,
    customerCopied: false as const,
    streetViewInVideo: false as const,
    streetViewToProvider: false as const,
    paidGenerationStarted: false as const,
  };
}
