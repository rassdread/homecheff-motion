/**
 * Owner-review concept for O DENNENBOOM version 11.
 * Location master is the approved outdoor composition.
 * Rejected handover and cartoon Demy stay out.
 */

export const EPISODE_3_V11_TARGET_SECONDS = { min: 38, max: 44 };

export const EPISODE_3_V11_REJECTED_PLATES = ["ep3-flashback-handover", "ep3-flashback-demy-cartoon"] as const;

export const EPISODE_3_V11_COMMERCIAL_VO =
  "Ook zin in verse oliebollen? Haal ze bij de oliebollenkraam in Vlaardingen, bij de Praxis. Of kijk op HomeCheff of er een bezorger bij jou in de buurt beschikbaar is!";

export const EPISODE_3_V11_CARD_1 = ["Oliebollenkraam Vlaardingen", "Bij de Praxis"] as const;
export const EPISODE_3_V11_CARD_2 = ["Liever laten bezorgen?", "Bekijk beschikbare bezorgers in jouw buurt", "homecheff.eu"] as const;

export const EPISODE_3_V11_SERGIO_PUNCHLINE = "Ik KÉN… me mensen.";
export const EPISODE_3_V11_SERGIO_SUBTITLE = "Ik ken m’n mensen.";

export type V11ShotPlan = {
  id: string;
  seconds: number;
  plateId: string;
  speechFrom?: string;
  subtitle?: string | null;
};

export const EPISODE_3_V11_SHOTS: V11ShotPlan[] = [
  { id: "ep3-plant", seconds: 3, plateId: "ep3-plant", speechFrom: "ep3-plant" },
  { id: "ep3-oliebollen", seconds: 2, plateId: "ep3-oliebollen", speechFrom: "ep3-oliebollen" },
  { id: "ep3-rasta", seconds: 2, plateId: "ep3-rasta", speechFrom: "ep3-rasta" },
  { id: "ep3-count", seconds: 2, plateId: "ep3-count", speechFrom: "ep3-count" },
  { id: "ep3-rasta-twenty", seconds: 3, plateId: "ep3-rasta-twenty", speechFrom: "ep3-rasta-twenty" },
  { id: "ep3-cheff", seconds: 3, plateId: "ep3-cheff" },
  { id: "ep3-sergio", seconds: 3, plateId: "ep3-sergio", speechFrom: "ep3-sergio" },
  { id: "ep3-cheff-bag", seconds: 2, plateId: "ep3-cheff-bag" },
  { id: "ep3-flashback-transition", seconds: 1, plateId: "ep3-bag-closeup", subtitle: "10 MINUTEN EERDER…" },
  { id: "ep3-flashback-stall", seconds: 3, plateId: "ep3-flashback-stall" },
  { id: "ep3-flashback-product", seconds: 2, plateId: "ep3-flashback-product", speechFrom: "commercial" },
  { id: "ep3-flashback-demy", seconds: 2, plateId: "ep3-flashback-demy" },
  { id: "ep3-flashback-bag-hold", seconds: 2, plateId: "ep3-flashback-leave" },
  { id: "ep3-flashback-leave", seconds: 3, plateId: "ep3-flashback-leave" },
  { id: "ep3-return-living-room", seconds: 2, plateId: "ep3-cheff-bag" },
  { id: "ep3-final-pose", seconds: 5, plateId: "ep3-final-pose", speechFrom: "ep3-final-pose" },
];

export function episode3V11UsesRejectedAsset(plateIds: string[]): boolean {
  return plateIds.some((id) => (EPISODE_3_V11_REJECTED_PLATES as readonly string[]).includes(id) || /handover|cartoon/i.test(id));
}

export function episode3V11DuplicateCommercialScenes(shotIds: string[]): boolean {
  return shotIds.some((id) => id.startsWith("ep3-commercial-"));
}

export function episode3V11PlannedSeconds(): number {
  return EPISODE_3_V11_SHOTS.reduce((sum, shot) => sum + shot.seconds, 0);
}

export function commercialTextForbidden(text: string): boolean {
  return /Demy|Sweet & Salt|Zevenmanshaven Oost 4/i.test(text);
}
