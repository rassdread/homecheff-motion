/**
 * Owner-review concept for O DENNENBOOM version 10.
 * Unpaid remount from existing approved plates. Rejected handover stays out.
 */

export const EPISODE_3_V10_TARGET_SECONDS = { min: 38, max: 42 };

export const EPISODE_3_V10_REJECTED_PLATES = ["ep3-flashback-handover"] as const;

export const EPISODE_3_V10_COMMERCIAL_VO =
  "Ook zin in verse oliebollen? Haal ze bij Demy van Sweet & Salt, bij de Praxis in Vlaardingen.";

export const EPISODE_3_V10_COMMERCIAL_ALTERNATIVE =
  "Ook zin in verse oliebollen? Haal ze bij Demy van Oliebollenkraam Vlaardingen, bij de Praxis.";

export type V10ShotPlan = {
  id: string;
  seconds: number;
  plateId: string;
  speechFrom?: string;
  subtitle?: string | null;
};

export const EPISODE_3_V10_SHOTS: V10ShotPlan[] = [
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

export function episode3V10UsesRejectedHandover(plateIds: string[]): boolean {
  return plateIds.includes("ep3-flashback-handover");
}

export function episode3V10DuplicateCommercialScenes(shotIds: string[]): boolean {
  return shotIds.some((id) => id.startsWith("ep3-commercial-"));
}

export function episode3V10PlannedSeconds(): number {
  return EPISODE_3_V10_SHOTS.reduce((sum, shot) => sum + shot.seconds, 0);
}
