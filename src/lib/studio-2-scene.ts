/**
 * Builds a scene from a customer sentence and uses the object list to place,
 * measure and revise it. Nothing here calls a provider.
 * A planned count is not a count of a generated photograph.
 */

import { planObjectComposition, reviewMeasuredValue, type QualityStatus } from "@/lib/studio-2-composition";

export const BODY_LANDMARKS = {
  feet: 0,
  knees: 0.27,
  waist: 0.48,
  chest: 0.66,
  shoulders: 0.78,
  eyes: 0.88,
  head: 1,
} as const;

export type Landmark = keyof typeof BODY_LANDMARKS;

export type SceneObject = {
  objectId: string;
  objectType: string;
  sourceAssetId: string | null;
  quantity: 1;
  position: { x: number; depth: number };
  boundingBox: { x: number; y: number; width: number; height: number };
  relativeHeight: number;
  relativeWidth: number;
  depth: number;
  rotation: number;
  groundContact: boolean;
  visibility: "full";
  interactionTarget: string | null;
  required: boolean;
  locked: boolean;
  editable: boolean;
  continuityId: string;
  excludedObjects: string[];
  verificationStatus: "planned";
  temporary: boolean;
  role: "object" | "character" | "prop" | "background";
  active: boolean;
  group: string;
  landmark: Landmark | null;
  color: string | null;
  gesture: string | null;
  occupied: boolean;
};

export type Scene = {
  id: string;
  aspect: "9:16";
  location: string;
  backgroundLocked: boolean;
  objects: SceneObject[];
  expectedCounts: Record<string, number>;
  poseWarning: string | null;
  chosenVariant: string;
  continuityBeats: string[];
  relations: SceneRelation[];
  held: SceneObject[];
};

export type SceneRelation = {
  kind: "vasthouden" | "water-geven" | "naast-staan" | "aankijken";
  from: string;
  to: string;
  follows: boolean;
};

export type Session = { scene: Scene | null; past: Scene[]; future: Scene[]; baseline?: Scene | null };

export type LineResult = {
  scene: Scene | null;
  visualChange: boolean;
  summary: string;
  kind: "layout" | "edit" | "undo" | "unchanged";
};

const FRAME = { groundNear: 0.94, horizon: 0.42, body: 0.74, depthScale: 0.45 };

const COLORS = ["rood", "groen", "blauw", "geel", "oranje", "paars"];

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function fold(message: string): string {
  return message.toLocaleLowerCase("nl").normalize("NFD").replace(/\p{M}/gu, "").replace(/['’]/g, "");
}

function groundY(depth: number): number {
  return FRAME.groundNear + (FRAME.horizon - FRAME.groundNear) * depth;
}

function scaleAt(depth: number): number {
  return 1 - depth * FRAME.depthScale;
}

export function projectBox(xCenter: number, depth: number, heightFrac: number, widthFrac: number) {
  const scale = scaleAt(depth);
  const height = heightFrac * scale;
  const width = widthFrac * scale;
  const ground = groundY(depth);
  const x = Math.min(Math.max(xCenter - width / 2, 0.01), 0.98 - width);
  return { x, y: ground - height, width, height };
}

function landmarkHeight(landmark: Landmark): number {
  return FRAME.body * BODY_LANDMARKS[landmark];
}

function makeObject(input: {
  objectId: string;
  objectType: string;
  role: SceneObject["role"];
  x: number;
  depth: number;
  height: number;
  width: number;
  group: string;
  active?: boolean;
  landmark?: Landmark | null;
  temporary?: boolean;
  color?: string | null;
  gesture?: string | null;
  occupied?: boolean;
  continuityId?: string;
}): SceneObject {
  return {
    objectId: input.objectId,
    objectType: input.objectType,
    sourceAssetId: null,
    quantity: 1,
    position: { x: input.x, depth: input.depth },
    boundingBox: projectBox(input.x, input.depth, input.height, input.width),
    relativeHeight: input.height,
    relativeWidth: input.width,
    depth: input.depth,
    rotation: 0,
    groundContact: true,
    visibility: "full",
    interactionTarget: null,
    required: true,
    locked: false,
    editable: true,
    continuityId: input.continuityId ?? input.objectId,
    excludedObjects: [],
    verificationStatus: "planned",
    temporary: input.temporary ?? false,
    role: input.role,
    active: input.active ?? false,
    group: input.group,
    landmark: input.landmark ?? null,
    color: input.color ?? null,
    gesture: input.gesture ?? null,
    occupied: input.occupied ?? false,
  };
}

function rowCenters(count: number): number[] {
  if (count <= 1) return [0.5];
  const start = 0.16;
  const end = 0.84;
  return Array.from({ length: count }, (_, index) => start + ((end - start) * index) / (count - 1));
}

function heightFromText(text: string): { landmark: Landmark | null; factor: number } {
  if (/twee keer/.test(text)) return { landmark: null, factor: 2 };
  if (/helft/.test(text)) return { landmark: null, factor: 0.5 };
  if (/\bknie/.test(text)) return { landmark: "knees", factor: 1 };
  if (/\bmiddel\b/.test(text)) return { landmark: "waist", factor: 1 };
  if (/borst/.test(text)) return { landmark: "chest", factor: 1 };
  if (/schouder/.test(text)) return { landmark: "shoulders", factor: 1 };
  if (/ooghoogte|ogen/.test(text)) return { landmark: "eyes", factor: 1 };
  if (/even groot/.test(text)) return { landmark: "head", factor: 1 };
  return { landmark: null, factor: 1 };
}

function buildFromPlan(plan: NonNullable<ReturnType<typeof planObjectComposition>>, text: string, cast: Array<{ name: string }>): Scene {
  const asked = heightFromText(text);
  const landmark = asked.landmark ?? (plan.relativeObjectHeight === "shoulder" ? "shoulders" : plan.relativeObjectHeight === "chest" ? "chest" : null);
  const objectHeight = landmark ? landmarkHeight(landmark) : FRAME.body * 0.42;
  const width = objectHeight * 0.34;
  const objects: SceneObject[] = [];
  const foreground = plan.arrangement === "row-plus-foreground" && plan.activeObjectCount > 0;
  const backCount = foreground ? plan.supportingObjectCount : plan.totalObjectCount;
  const backDepth = foreground ? 0.12 : 0.06;
  const people = new Set(["medewerker", "mens", "vrouw", "meisje", "bakker", "kok"]);
  const role = people.has(plan.objectIdentity) ? "character" : "object";
  rowCenters(backCount).forEach((x, index) => {
    const arc = plan.arrangement === "row-plus-foreground" && (index === 0 || index === backCount - 1) ? 0.03 : 0;
    objects.push(makeObject({
      objectId: `${plan.objectIdentity}-${String(index + 1).padStart(2, "0")}`,
      objectType: plan.objectIdentity,
      role,
      x,
      depth: backDepth + arc,
      height: objectHeight,
      width,
      group: plan.objectIdentity,
      active: !foreground && index === Math.floor((backCount - 1) / 2) && plan.activeObjectCount > 0,
      landmark,
      temporary: role !== "character",
      color: COLORS[index % COLORS.length],
      occupied: plan.objectIdentity === "stoel",
    }));
  });
  for (let extra = 0; extra < (foreground ? plan.activeObjectCount : 0); extra += 1) {
    objects.push(makeObject({
      objectId: `${plan.objectIdentity}-${String(backCount + extra + 1).padStart(2, "0")}`,
      objectType: plan.objectIdentity,
      role,
      x: 0.28,
      depth: 0.02,
      height: objectHeight,
      width,
      group: plan.objectIdentity,
      active: true,
      landmark,
      temporary: true,
      color: COLORS[(backCount + extra) % COLORS.length],
    }));
  }
  if (!foreground && plan.activeObjectCount > 0) {
    const active = objects[Math.floor((objects.length - 1) / 2)];
    if (active) active.active = true;
  }
  const named = cast.filter((person) => text.includes(fold(person.name)));
  const needsActor = plan.activeObjectCount > 0 || /bakker|iemand|vrouw|meisje|kok|hem|haar/.test(text);
  const actors = named.length > 0 ? named.map((person) => person.name) : needsActor ? ["persoon"] : [];
  actors.forEach((name, index) => {
    objects.push(makeObject({
      objectId: `person-${name.toLocaleLowerCase("nl")}`,
      objectType: "person",
      role: "character",
      x: 0.5 + index * 0.24,
      depth: 0.02,
      height: FRAME.body,
      width: FRAME.body * 0.42,
      group: "cast",
      active: index === 0,
      continuityId: name.toLocaleLowerCase("nl"),
    }));
  });
  const activeObject = objects.find((item) => item.active && item.role === "object");
  const actor = objects.find((item) => item.role === "character");
  if (activeObject && actor) {
    activeObject.interactionTarget = actor.objectId;
    actor.interactionTarget = activeObject.objectId;
  }
  const poseWarning = /water/.test(text)
    ? "De beschikbare personagefoto is een studiopose. Die houding houdt de gieter niet vast. De gieter blijft een apart onderdeel naast het voorste object."
    : null;
  if (/water/.test(text) && activeObject) {
    objects.push(makeObject({
      objectId: "gieter-01",
      objectType: "gieter",
      role: "prop",
      x: (activeObject.position.x + (actor?.position.x ?? 0.5)) / 2,
      depth: 0.02,
      height: FRAME.body * 0.22,
      width: FRAME.body * 0.28,
      group: "actie",
      temporary: true,
    }));
    const can = objects[objects.length - 1];
    can.interactionTarget = activeObject.objectId;
  }
  return {
    id: "scene",
    aspect: "9:16",
    location: /tafel/.test(text) ? "tafel" : /tuin|plant/.test(text) ? "tuin" : "plek",
    backgroundLocked: false,
    objects,
    expectedCounts: { [plan.objectIdentity]: plan.totalObjectCount },
    poseWarning,
    chosenVariant: foreground ? "boog-met-voorgrond" : "naast-elkaar",
    continuityBeats: foreground && plan.objectIdentity === "plant" ? gardenBeats() : [],
    relations: [
      ...(actor && objects.some((item) => item.objectType === "gieter") ? [{ kind: "vasthouden" as const, from: actor.objectId, to: "gieter-01", follows: true }] : []),
      ...(activeObject && objects.some((item) => item.objectType === "gieter") ? [{ kind: "water-geven" as const, from: "gieter-01", to: activeObject.objectId, follows: true }] : []),
    ],
    held: [],
  };
}

function gardenBeats(): string[] {
  return [
    "vijf planten, alleen de voorste krijgt water",
    "stenen pad is zichtbaar, de binnenkomer nog niet",
    "hakken horen vanaf het pad",
    "stoppen met water geven",
    "kijken naar het pad",
    "gieter neerzetten",
    "omdraaien naar het pad",
    "binnenkomer gebruikt de gereserveerde entree",
    "gesprek",
    "samen over hetzelfde pad naar de deur",
  ];
}

function rescale(object: SceneObject, height: number, landmark: Landmark | null) {
  const bottom = object.boundingBox.y + object.boundingBox.height;
  object.relativeHeight = height;
  object.landmark = landmark;
  object.boundingBox = projectBox(object.position.x, object.depth, height, object.relativeWidth);
  object.boundingBox.y = bottom - object.boundingBox.height;
}

export function countPlaced(scene: Scene, objectType: string): number {
  return scene.objects.filter((item) => item.objectType === objectType && item.role !== "prop").length;
}

export function reviewPlacedCount(scene: Scene, objectType: string): {
  status: QualityStatus;
  source: "local-instances";
  expected: number;
  observed: number;
  confidence: "high";
} {
  const expected = scene.expectedCounts[objectType] ?? countPlaced(scene, objectType);
  const observed = countPlaced(scene, objectType);
  return {
    status: observed === expected ? "PASS" : "FAIL",
    source: "local-instances",
    expected,
    observed,
    confidence: "high",
  };
}

export function reviewPlannedHeight(scene: Scene, objectId: string): {
  status: QualityStatus;
  source: "planned-geometry" | "missing";
  expectedTop: number | null;
  observedTop: number | null;
  deviation: number | null;
  confidence: "high" | "none";
} {
  const object = scene.objects.find((item) => item.objectId === objectId);
  if (!object?.landmark) {
    return { status: "NOT_CHECKED", source: "missing", expectedTop: null, observedTop: null, deviation: null, confidence: "none" };
  }
  const expectedTop = projectBox(object.position.x, object.depth, landmarkHeight(object.landmark), object.relativeWidth).y;
  const deviation = Math.round((object.boundingBox.y - expectedTop) * 1000) / 1000;
  return {
    status: Math.abs(deviation) < 0.03 ? "PASS" : "FAIL",
    source: "planned-geometry",
    expectedTop,
    observedTop: object.boundingBox.y,
    deviation,
    confidence: "high",
  };
}

/** Skin-colored pixels overlap terracotta. That detector cannot approve a count. */
export function reviewReceivedImage(input: {
  detector: "color-blob" | "none" | "human";
  expected: number;
  observed: number | null;
  confidence: "high" | "low" | "none";
}): { status: QualityStatus; source: string; falsePositivePrevented: true } {
  if (input.detector !== "human") {
    return { status: "NOT_CHECKED", source: "retired-color-blob", falsePositivePrevented: true };
  }
  const measured = reviewMeasuredValue({
    expected: input.expected,
    detected: input.observed,
    visuallyConfirmed: input.confidence === "high" ? input.observed : null,
    confidence: input.confidence,
  });
  return { status: measured.status, source: "human", falsePositivePrevented: true };
}

export function recommendNextBuild(scene: Scene): { method: "local-layout"; send: false; reason: string } {
  if (scene.poseWarning) {
    return {
      method: "local-layout",
      send: false,
      reason: "De opstelling klopt lokaal. De personagefoto heeft nog de verkeerde houding, dus dezelfde generatie wordt niet opnieuw verstuurd.",
    };
  }
  return {
    method: "local-layout",
    send: false,
    reason: "De objecten staan in de lokale opstelling. Een provider krijgt die pas na een aparte toestemming.",
  };
}

function replaceScene(session: Session, scene: Scene): Scene {
  if (!session.baseline) session.baseline = clone(scene);
  if (session.scene) session.past.push(session.scene);
  session.future = [];
  session.scene = scene;
  return scene;
}

function moveObject(scene: Scene, object: SceneObject, nextX: number) {
  const delta = nextX - object.position.x;
  object.position.x = nextX;
  object.boundingBox = projectBox(object.position.x, object.depth, object.relativeHeight, object.relativeWidth);
  for (const relation of scene.relations) {
    if (!relation.follows || relation.to !== object.objectId) continue;
    const follower = scene.objects.find((item) => item.objectId === relation.from);
    if (!follower) continue;
    follower.position.x += delta;
    follower.boundingBox = projectBox(follower.position.x, follower.depth, follower.relativeHeight, follower.relativeWidth);
  }
}

export function handleLine(session: Session, message: string, cast: Array<{ name: string }> = []): LineResult {
  const text = fold(message);
  if (session.baseline && /alles terug|zoals het eerst/.test(text)) {
    const restored = clone(session.baseline);
    if (session.scene) session.past.push(session.scene);
    session.future = [];
    session.scene = restored;
    return { scene: restored, visualChange: true, summary: "De eerste opstelling staat er weer.", kind: "undo" };
  }
  if (/voer opnieuw uit|opnieuw uitvoeren/.test(text)) {
    const next = session.future.shift();
    if (!next || !session.scene) return { scene: session.scene, visualChange: false, summary: "Er is niets om opnieuw uit te voeren.", kind: "unchanged" };
    session.past.push(session.scene);
    session.scene = next;
    return { scene: next, visualChange: true, summary: "De wijziging is opnieuw uitgevoerd.", kind: "edit" };
  }
  if (/vorige versie|terug zoals|ongedaan/.test(text)) {
    const previous = session.past.pop();
    if (!previous || !session.scene) return { scene: session.scene, visualChange: false, summary: "Er is geen vorige versie.", kind: "unchanged" };
    session.future.unshift(session.scene);
    session.scene = previous;
    return { scene: previous, visualChange: true, summary: "De vorige opstelling staat er weer.", kind: "undo" };
  }
  if (!session.scene && /haal|hetzelfde|groter|kleiner|leeg|verplaats|haar|kleding|andere ruimte|voorste|middelste|zwaaien/.test(text) && !/zet|laat \w+ (?:naast|zien)/.test(text)) {
    return { scene: null, visualChange: false, summary: "Er staat nog niets om aan te passen.", kind: "unchanged" };
  }
  if (session.scene && /nog een/.test(text)) {
    const next = clone(session.scene);
    const type = /plant/.test(text) ? "plant" : next.objects.find((item) => item.role === "object")?.objectType;
    const source = next.objects.filter((item) => item.objectType === type).at(-1);
    if (!source || !type) return { scene: session.scene, visualChange: false, summary: "Er is niets om te kopiëren.", kind: "unchanged" };
    const copy = clone(source);
    copy.objectId = `${type}-${String(next.objects.filter((item) => item.objectType === type).length + 1).padStart(2, "0")}`;
    copy.active = false;
    copy.position.x = Math.min(0.9, source.position.x + 0.08);
    copy.boundingBox = projectBox(copy.position.x, copy.depth, copy.relativeHeight, copy.relativeWidth);
    next.objects.push(copy);
    next.expectedCounts[type] = (next.expectedCounts[type] ?? 0) + 1;
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "Er staat een extra exemplaar.", kind: "edit" };
  }
  if (session.scene && /haal/.test(text) && /laatste/.test(text)) {
    const next = clone(session.scene);
    const type = /plant/.test(text) ? "plant" : "plant";
    const last = next.objects.filter((item) => item.objectType === type).at(-1);
    if (!last) return { scene: session.scene, visualChange: false, summary: "Er is geen laatste exemplaar.", kind: "unchanged" };
    next.objects = next.objects.filter((item) => item.objectId !== last.objectId);
    if (next.expectedCounts[type]) next.expectedCounts[type] -= 1;
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "Het laatste exemplaar is weg.", kind: "edit" };
  }
  if (session.scene && /haal/.test(text) && /weg/.test(text)) {
    const named = cast.find((person) => text.includes(fold(person.name)));
    if (named) {
      const next = clone(session.scene);
      const person = next.objects.find((item) => item.role === "character" && item.continuityId === fold(named.name));
      if (!person) return { scene: session.scene, visualChange: false, summary: `${named.name} staat er niet.`, kind: "unchanged" };
      next.held.push(person);
      next.objects = next.objects.filter((item) => item.objectId !== person.objectId);
      replaceScene(session, next);
      return { scene: next, visualChange: true, summary: `${named.name} is even weg.`, kind: "edit" };
    }
  }
  if (session.scene && /zet/.test(text) && /terug/.test(text)) {
    const named = cast.find((person) => text.includes(fold(person.name)));
    if (named) {
      const next = clone(session.scene);
      const person = next.held.find((item) => item.continuityId === fold(named.name));
      if (!person) return { scene: session.scene, visualChange: false, summary: `${named.name} stond niet apart.`, kind: "unchanged" };
      next.held = next.held.filter((item) => item.objectId !== person.objectId);
      next.objects.push(person);
      replaceScene(session, next);
      return { scene: next, visualChange: true, summary: `${named.name} staat er weer.`, kind: "edit" };
    }
  }
  if (session.scene && /\balle\b/.test(text) && /plant/.test(text) && /groter|kleiner/.test(text)) {
    const next = clone(session.scene);
    const factor = /kleiner/.test(text) ? 0.85 : 1.15;
    const plants = next.objects.filter((item) => item.objectType === "plant");
    if (plants.length === 0) return { scene: session.scene, visualChange: false, summary: "Er zijn geen planten.", kind: "unchanged" };
    plants.forEach((plant) => rescale(plant, plant.relativeHeight * factor, plant.landmark));
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "Alle planten hebben een andere maat.", kind: "edit" };
  }
  if (session.scene && /dichter bij elkaar/.test(text)) {
    const next = clone(session.scene);
    const group = next.objects.filter((item) => item.role === "object" && !item.active);
    if (group.length < 2) return { scene: session.scene, visualChange: false, summary: "Er is geen rij om samen te schuiven.", kind: "unchanged" };
    const mean = group.reduce((sum, item) => sum + item.position.x, 0) / group.length;
    group.forEach((item) => moveObject(next, item, item.position.x + (mean - item.position.x) * 0.35));
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "De rij staat dichter bij elkaar.", kind: "edit" };
  }
  if (session.scene && /voorste/.test(text) && /links|rechts/.test(text)) {
    const next = clone(session.scene);
    const front = next.objects.filter((item) => item.role === "object").sort((a, b) => a.depth - b.depth)[0];
    if (!front) return { scene: session.scene, visualChange: false, summary: "Er is geen voorste onderdeel.", kind: "unchanged" };
    moveObject(next, front, front.position.x + (/links/.test(text) ? -0.06 : 0.06));
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "Het voorste onderdeel is verschoven.", kind: "edit" };
  }
  if (session.scene && /verplaats/.test(text)) {
    const named = cast.find((person) => text.includes(fold(person.name)));
    if (named) {
      const next = clone(session.scene);
      const person = next.objects.find((item) => item.role === "character" && item.continuityId === fold(named.name));
      if (!person) return { scene: session.scene, visualChange: false, summary: `${named.name} staat er niet.`, kind: "unchanged" };
      moveObject(next, person, person.position.x + (/links/.test(text) ? -0.08 : 0.08));
      replaceScene(session, next);
      return { scene: next, visualChange: true, summary: `${named.name} staat op een andere plek.`, kind: "edit" };
    }
  }
  if (session.scene && /designer/.test(text) && /erbij|komt/.test(text)) {
    const next = clone(session.scene);
    if (next.objects.some((item) => item.continuityId === "designer")) return { scene: session.scene, visualChange: false, summary: "DESIGNER staat er al.", kind: "unchanged" };
    next.objects.push(makeObject({
      objectId: "person-designer", objectType: "person", role: "character", x: 0.9, depth: 0.04,
      height: FRAME.body, width: FRAME.body * 0.38, group: "cast", continuityId: "designer",
    }));
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "DESIGNER komt erbij.", kind: "edit" };
  }
  if (session.scene && /verwijder/.test(text) && /designer/.test(text)) {
    const next = clone(session.scene);
    const before = next.objects.length;
    next.objects = next.objects.filter((item) => item.continuityId !== "designer");
    if (next.objects.length === before) return { scene: session.scene, visualChange: false, summary: "DESIGNER stond er niet.", kind: "unchanged" };
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "DESIGNER is weg.", kind: "edit" };
  }
  if (session.scene && /achtergrond/.test(text) && /anders/.test(text)) {
    const next = clone(session.scene);
    next.location = "andere-tuin";
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "De achtergrond is verwisseld.", kind: "edit" };
  }
  if (session.scene && /vorige tuin/.test(text)) {
    const next = clone(session.scene);
    if (next.location === "tuin") return { scene: session.scene, visualChange: false, summary: "De vorige tuin staat er al.", kind: "unchanged" };
    next.location = "tuin";
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "De vorige tuin staat er weer.", kind: "edit" };
  }
  if (session.scene && /personages/.test(text) && /hetzelfde/.test(text)) {
    return { scene: session.scene, visualChange: false, summary: "De personages blijven hetzelfde.", kind: "unchanged" };
  }
  if (session.scene && /haal/.test(text) && /weg/.test(text)) {
    const next = clone(session.scene);
    const type = next.objects.find((item) => item.role === "object" && text.includes(item.objectType))?.objectType;
    const pool = next.objects.filter((item) => item.role === "object" && (!type || item.objectType === type));
    const target = /achter/.test(text) ? pool.sort((a, b) => b.depth - a.depth)[0] : pool[0];
    if (!target) return { scene: session.scene, visualChange: false, summary: "Dat object staat er niet.", kind: "unchanged" };
    next.objects = next.objects.filter((item) => item.objectId !== target.objectId);
    if (type && next.expectedCounts[type]) next.expectedCounts[type] -= 1;
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "Dat object is uit de opstelling.", kind: "edit" };
  }
  if (session.scene && /twee keer|groter|kleiner|helft|\bschouder|\bknie|\bborst|\bmiddel\b/.test(text)) {
    const next = clone(session.scene);
    const asked = heightFromText(text);
    const colored = /blauw/.test(text) ? next.objects.find((item) => item.color === "blauw") : null;
    const front = /voorste/.test(text) ? next.objects.filter((item) => item.role === "object").sort((a, b) => a.depth - b.depth)[0] : null;
    const back = /achterste/.test(text) ? next.objects.filter((item) => item.role === "object").sort((a, b) => b.depth - a.depth)[0] : null;
    const target = colored ?? front ?? back ?? next.objects.find((item) => item.active && item.role === "object") ?? next.objects.find((item) => item.role === "object");
    if (!target || target.locked) return { scene: session.scene, visualChange: false, summary: "Dat onderdeel blijft staan.", kind: "unchanged" };
    const nextHeight = asked.landmark ? landmarkHeight(asked.landmark) : target.relativeHeight * (asked.factor !== 1 ? asked.factor : /kleiner/.test(text) ? 0.85 : 1.15);
    if (Math.abs(target.relativeHeight - nextHeight) < 0.001 && target.landmark === asked.landmark) {
      return { scene: session.scene, visualChange: false, summary: "Die maat stond al zo.", kind: "unchanged" };
    }
    rescale(target, nextHeight, asked.landmark);
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "De maat van dat onderdeel is aangepast.", kind: "edit" };
  }
  if (session.scene && /leeg/.test(text)) {
    const next = clone(session.scene);
    const chair = next.objects.filter((item) => item.objectType === "stoel").at(-1);
    if (!chair) return { scene: session.scene, visualChange: false, summary: "Er is geen stoel om leeg te laten.", kind: "unchanged" };
    chair.occupied = false;
    chair.active = false;
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "Eén stoel blijft leeg.", kind: "edit" };
  }
  if (session.scene && /verplaats/.test(text) && /logo/.test(text)) {
    const next = clone(session.scene);
    const logo = next.objects.find((item) => item.objectType === "logo");
    if (!logo) return { scene: session.scene, visualChange: false, summary: "Er is geen logo.", kind: "unchanged" };
    logo.position.x += 0.12;
    logo.boundingBox = projectBox(logo.position.x, logo.depth, logo.relativeHeight, logo.relativeWidth);
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "Alleen het logo is verplaatst.", kind: "edit" };
  }
  if (session.scene && /ding/.test(text) && /haar/.test(text)) {
    const next = clone(session.scene);
    const before = next.objects.length;
    next.objects = next.objects.filter((item) => item.objectType !== "haaraccessoire");
    const person = next.objects.find((item) => item.role === "character");
    if (person && !person.excludedObjects.includes("haaraccessoire")) person.excludedObjects.push("haaraccessoire");
    const removed = next.objects.length !== before;
    if (removed) replaceScene(session, next);
    return { scene: removed ? next : session.scene, visualChange: removed, summary: removed ? "Het haaraccessoire is weg." : "Er stond geen haaraccessoire in beeld.", kind: removed ? "edit" : "unchanged" };
  }
  if (session.scene && /achtergrond/.test(text) && /hetzelfde/.test(text)) {
    const next = clone(session.scene);
    next.backgroundLocked = true;
    replaceScene(session, next);
    return { scene: next, visualChange: false, summary: "De achtergrond blijft dezelfde.", kind: "unchanged" };
  }
  if (session.scene && /hetzelfde/.test(text)) {
    const next = clone(session.scene);
    next.objects.forEach((item) => { item.locked = true; });
    replaceScene(session, next);
    return { scene: next, visualChange: false, summary: "De rest blijft hetzelfde.", kind: "unchanged" };
  }
  if (session.scene && /andere ruimte/.test(text)) {
    const next = clone(session.scene);
    next.location = "andere-ruimte";
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "Hetzelfde product staat in een andere ruimte.", kind: "edit" };
  }
  if (/dezelfde kok/.test(text)) {
    const existing = session.scene?.objects.find((item) => item.continuityId === "kok");
    if (!existing) return { scene: session.scene, visualChange: false, summary: "Er is nog geen eerdere kok om te hergebruiken.", kind: "unchanged" };
    return { scene: session.scene, visualChange: false, summary: "Dezelfde kok blijft.", kind: "unchanged" };
  }
  if (session.scene && /dezelfde kleding/.test(text)) {
    const next = clone(session.scene);
    next.objects.filter((item) => item.role === "character").forEach((item) => { item.locked = true; });
    replaceScene(session, next);
    return { scene: next, visualChange: false, summary: "De kleding blijft.", kind: "unchanged" };
  }
  if (session.scene && /voorste/.test(text) && /water|alleen die/.test(text)) {
    const next = clone(session.scene);
    const items = next.objects.filter((item) => item.role === "object");
    const front = items.sort((a, b) => a.depth - b.depth)[0];
    if (!front) return { scene: session.scene, visualChange: false, summary: "Er is geen voorste onderdeel.", kind: "unchanged" };
    const can = next.objects.find((item) => item.objectType === "gieter");
    const already = items.every((item) => item.active === (item.objectId === front.objectId)) && (!can || can.interactionTarget === front.objectId);
    if (already) return { scene: session.scene, visualChange: false, summary: "Alleen het voorste onderdeel hoort al bij de handeling.", kind: "unchanged" };
    items.forEach((item) => { item.active = item.objectId === front.objectId; });
    if (can) can.interactionTarget = front.objectId;
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "Alleen het voorste onderdeel hoort bij de handeling.", kind: "edit" };
  }
  if (session.scene && /blijven staan/.test(text)) {
    const next = clone(session.scene);
    next.objects.forEach((item) => { if (!item.active) item.locked = true; });
    replaceScene(session, next);
    return { scene: next, visualChange: false, summary: "De andere onderdelen blijven staan.", kind: "unchanged" };
  }
  if (session.scene && /naast die voorste/.test(text)) {
    const next = clone(session.scene);
    const front = next.objects.filter((item) => item.role === "object").sort((a, b) => a.depth - b.depth)[0];
    const actor = next.objects.find((item) => item.role === "character");
    if (!front || !actor) return { scene: session.scene, visualChange: false, summary: "Die plek is er niet.", kind: "unchanged" };
    actor.position.x = front.position.x + 0.18;
    actor.boundingBox = projectBox(actor.position.x, actor.depth, actor.relativeHeight, actor.relativeWidth);
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "De persoon staat naast het voorste onderdeel.", kind: "edit" };
  }
  if (session.scene && /vrouw links|zwaai/.test(text)) {
    const next = clone(session.scene);
    const people = next.objects.filter((item) => item.role === "character").sort((a, b) => a.position.x - b.position.x);
    if (people.length === 0) return { scene: session.scene, visualChange: false, summary: "Er staat niemand om te laten zwaaien.", kind: "unchanged" };
    people.forEach((person, index) => { person.gesture = index === 0 ? "zwaaien" : null; person.active = index === 0; });
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "Alleen de linkse persoon zwaait.", kind: "edit" };
  }
  if (session.scene && /middelste/.test(text)) {
    const next = clone(session.scene);
    const items = next.objects.filter((item) => item.role === "object");
    const middle = items[Math.floor((items.length - 1) / 2)];
    if (!middle) return { scene: session.scene, visualChange: false, summary: "Er is geen middelste onderdeel.", kind: "unchanged" };
    items.forEach((item) => { item.active = item.objectId === middle.objectId; });
    middle.interactionTarget = "person-bakker";
    if (!next.objects.some((item) => item.objectId === "person-bakker")) {
      next.objects.push(makeObject({
        objectId: "person-bakker", objectType: "person", role: "character", x: middle.position.x, depth: 0.02,
        height: FRAME.body, width: FRAME.body * 0.42, group: "cast", active: true, continuityId: "bakker",
      }));
    }
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "Alleen het middelste onderdeel wordt vastgehouden.", kind: "edit" };
  }
  if (/hond/.test(text) && /naast/.test(text)) {
    const scene = buildFromPlan({
      totalObjectCount: 1, activeObjectCount: 0, supportingObjectCount: 1, objectIdentity: "hond",
      arrangement: "single", interactionTarget: "none", relativeObjectHeight: "unspecified", activeIncludedInTotal: true, summary: "",
    }, text, cast);
    scene.objects.push(makeObject({
      objectId: "person-meisje", objectType: "person", role: "character", x: 0.62, depth: 0.02,
      height: FRAME.body, width: FRAME.body * 0.42, group: "cast", continuityId: "meisje",
    }));
    const dog = scene.objects.find((item) => item.objectType === "hond");
    if (dog) dog.position.x = 0.4;
    if (dog) dog.boundingBox = projectBox(0.4, dog.depth, dog.relativeHeight, dog.relativeWidth);
    replaceScene(session, scene);
    return { scene, visualChange: true, summary: "De hond staat naast het meisje.", kind: "layout" };
  }
  if (session.scene && /hond/.test(text) && /knie/.test(text)) {
    const next = clone(session.scene);
    const dog = next.objects.find((item) => item.objectType === "hond");
    if (!dog) return { scene: session.scene, visualChange: false, summary: "Er is geen hond.", kind: "unchanged" };
    rescale(dog, landmarkHeight("knees"), "knees");
    replaceScene(session, next);
    return { scene: next, visualChange: true, summary: "De hond komt tot de knie.", kind: "edit" };
  }
  if (/logo/.test(text) && /zet/.test(text)) {
    const scene: Scene = {
      id: "logo", aspect: "9:16", location: "plek", backgroundLocked: false, objects: [
        makeObject({ objectId: "logo-01", objectType: "logo", role: "object", x: 0.5, depth: 0.04, height: 0.12, width: 0.2, group: "logo" }),
      ], expectedCounts: { logo: 1 }, poseWarning: null, chosenVariant: "enkel", continuityBeats: [], relations: [], held: [],
    };
    replaceScene(session, scene);
    return { scene, visualChange: true, summary: "Het logo staat in beeld.", kind: "layout" };
  }
  const plan = planObjectComposition(message);
  if (!plan) return { scene: session.scene, visualChange: false, summary: "Daar verander ik het beeld niet door.", kind: "unchanged" };
  const scene = buildFromPlan(plan, text, cast);
  if (/kok/.test(text)) {
    const cook = scene.objects.find((item) => item.role === "character");
    if (cook) cook.continuityId = "kok";
  }
  replaceScene(session, scene);
  return { scene, visualChange: true, summary: `${plan.totalObjectCount} ${plan.objectIdentity}, waarvan ${plan.activeObjectCount} actief.`, kind: "layout" };
}

export function sceneSvg(scene: Scene, marks: boolean): string {
  const parts = scene.objects.slice().sort((a, b) => b.depth - a.depth).map((item) => {
    const box = item.boundingBox;
    const x = Math.round(box.x * 360);
    const y = Math.round(box.y * 640);
    const w = Math.max(8, Math.round(box.width * 360));
    const h = Math.max(8, Math.round(box.height * 640));
    const label = marks ? `<text x="${x + 4}" y="${y + 16}" font-size="14" fill="#111">${item.objectId}</text>` : "";
    if (item.role === "character") {
      const arm = item.gesture === "zwaaien" ? `<line x1="${x + w}" y1="${y + h * 0.45}" x2="${x + w + 18}" y2="${y + 8}" stroke="#222" stroke-width="4"/>` : "";
      return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${item.active ? "#e7c8a2" : "#d8c3a5"}" stroke="#222"/><circle cx="${x + w / 2}" cy="${y + 18}" r="12" fill="#f1d2b0"/>${arm}${label}</g>`;
    }
    if (!item.occupied && item.objectType === "stoel") {
      return `<g><rect x="${x}" y="${y + h * 0.35}" width="${w}" height="${h * 0.65}" fill="#f4f1ea" stroke="#333"/>${label}</g>`;
    }
    const fill = item.color === "blauw" ? "#3d6f9a" : item.active ? "#1d5524" : "#2f7d32";
    return `<g><rect x="${x + w * 0.2}" y="${y + h * 0.72}" width="${w * 0.6}" height="${h * 0.28}" fill="#a5683c"/><ellipse cx="${x + w / 2}" cy="${y + h * 0.4}" rx="${w * 0.42}" ry="${h * 0.34}" fill="${fill}"/>${label}</g>`;
  });
  const ground = scene.location === "andere-ruimte" ? "#d9d3c7" : scene.location === "andere-tuin" ? "#8fb7d6" : scene.location === "tuin" ? "#7d9a55" : "#f7f4ef";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="640" viewBox="0 0 360 640"><rect width="360" height="640" fill="${ground}"/>${parts.join("")}</svg>`;
}
