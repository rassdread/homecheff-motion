/**
 * World positions stay put when the camera changes.
 * A production owns its own anchors. Another customer does not inherit them.
 */

export type WorldAnchor = {
  id: string;
  kind: "ground" | "path" | "object" | "entrance" | "door";
  x: number;
  depth: number;
  locked: true;
};

export type ShotPlan = {
  id: string;
  camera: string;
  look: string;
  walk: string | null;
  visible: string[];
  offscreen: string[];
  reserved: string | null;
  activeObjectId: string | null;
};

export type WorldPlan = {
  ownerId: string;
  projectId: string;
  anchors: WorldAnchor[];
  shots: ShotPlan[];
};

export function sameWorld(before: WorldAnchor[], after: WorldAnchor[]): boolean {
  if (before.length !== after.length) return false;
  return before.every((anchor, index) => {
    const next = after[index];
    return next.id === anchor.id && next.x === anchor.x && next.depth === anchor.depth;
  });
}

export function openingReady(plan: WorldPlan): { ok: boolean; missing: string[] } {
  const opening = plan.shots[0];
  const missing: string[] = [];
  if (!opening) missing.push("opening");
  if (opening && !opening.visible.includes("pad")) missing.push("pad");
  if (opening && !opening.offscreen.includes("binnenkomer")) missing.push("binnenkomer-buiten-beeld");
  if (opening && opening.reserved !== "entree") missing.push("entree");
  if (opening && opening.activeObjectId !== "plant-05") missing.push("alleen-voorste-plant");
  const plants = plan.anchors.filter((item) => item.id.startsWith("plant-"));
  if (plants.length !== 5) missing.push("vijf-planten");
  if (!plan.anchors.some((item) => item.id === "pad")) missing.push("pad-vast");
  return { ok: missing.length === 0, missing };
}

const LAMP_ANCHORS: WorldAnchor[] = [
  { id: "tuin", kind: "ground", x: 0.5, depth: 0.5, locked: true },
  { id: "pad", kind: "path", x: 0.78, depth: 0.35, locked: true },
  { id: "deur", kind: "door", x: 0.82, depth: 0.72, locked: true },
  { id: "entree", kind: "entrance", x: 0.8, depth: 0.55, locked: true },
  { id: "plant-01", kind: "object", x: 0.22, depth: 0.42, locked: true },
  { id: "plant-02", kind: "object", x: 0.36, depth: 0.4, locked: true },
  { id: "plant-03", kind: "object", x: 0.5, depth: 0.38, locked: true },
  { id: "plant-04", kind: "object", x: 0.64, depth: 0.4, locked: true },
  { id: "plant-05", kind: "object", x: 0.34, depth: 0.18, locked: true },
];

export function lampWorld(): WorldPlan {
  const shots: ShotPlan[] = [
    { id: "opening", camera: "gras en planten, pad in beeld", look: "Rasta kijkt naar plant-05", walk: null, visible: ["tuin", "pad", "plant-01", "plant-02", "plant-03", "plant-04", "plant-05", "rasta", "cheff"], offscreen: ["binnenkomer"], reserved: "entree", activeObjectId: "plant-05" },
    { id: "hakken", camera: "zelfde wereld, iets naar het pad", look: "Rasta kijkt richting het pad", walk: null, visible: ["tuin", "pad", "plant-05", "rasta", "cheff"], offscreen: ["binnenkomer"], reserved: "entree", activeObjectId: null },
    { id: "omdraaien", camera: "Rasta en het pad", look: "Rasta kijkt het pad af richting de deur", walk: null, visible: ["tuin", "pad", "rasta"], offscreen: ["binnenkomer"], reserved: "entree", activeObjectId: null },
    { id: "gieter-neer", camera: "gras bij de voorste plant", look: "Rasta kijkt naar het pad", walk: null, visible: ["tuin", "pad", "plant-05", "rasta"], offscreen: [], reserved: "entree", activeObjectId: null },
    { id: "entree", camera: "het gereserveerde stuk pad", look: "Rasta en CHEFF kijken naar de binnenkomer", walk: "binnenkomer loopt over het pad naar de planten", visible: ["tuin", "pad", "entree", "rasta", "cheff", "binnenkomer"], offscreen: [], reserved: null, activeObjectId: null },
    { id: "gesprek", camera: "de drie bij de planten", look: "naar elkaar", walk: null, visible: ["tuin", "pad", "plant-05", "rasta", "cheff", "binnenkomer"], offscreen: [], reserved: null, activeObjectId: null },
    { id: "meelopen", camera: "achter hen over het pad", look: "naar de deur", walk: "alle drie over hetzelfde pad naar de deur", visible: ["pad", "deur", "rasta", "cheff", "binnenkomer"], offscreen: [], reserved: null, activeObjectId: null },
  ];
  return { ownerId: "local-steve", projectId: "local-episode-onder-de-lampen", anchors: LAMP_ANCHORS, shots };
}

export function worldFor(ownerId: string, projectId: string): WorldPlan | null {
  if (ownerId === "local-steve" && projectId === "local-episode-onder-de-lampen") return lampWorld();
  return null;
}
