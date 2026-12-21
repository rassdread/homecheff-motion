/**
 * Recurring props keep one locked reference across stills and motion.
 * A missing visual check stays needs_human. A prompt that drops the lock fails.
 */

export type LockedProductionObject = {
  id: string;
  label: string;
  color: string;
  material: string;
  size: string;
  fill: string;
  count: number | null;
  holders: string[];
  changeRule: string;
};

export type ObjectContinuityShot = {
  id: string;
  prompt: string;
  characters: string[];
};

type QcVerdict = "pass" | "fail" | "uncertain" | "needs_human" | "not_run";

export type ObjectContinuityFinding = {
  id: string;
  stage: "pre_production" | "pre_animation" | "post_animation" | "final_export";
  verdict: QcVerdict;
  note: string;
};

const BAG_WORDS = /\b(zak|paper bag|boodschappentas|tas)\b/i;

export const EPISODE_3_PAPER_BAG: LockedProductionObject = {
  id: "paper-bag",
  label: "grote bruine papieren zak",
  color: "brown kraft",
  material: "paper",
  size: "full adult bag",
  fill: "oliebollen with powdered sugar",
  count: 1,
  holders: ["Demy", "Sergio"],
  changeRule: "Sergio arrives without the bag. Demy fills the same large brown paper bag. Sergio leaves with that same filled bag. The later return keeps the same bag.",
};

export function lockedObjectPrompt(object: LockedProductionObject): string {
  const count = object.count == null ? "" : ` Exactly ${object.count}.`;
  const holders = object.holders.length ? ` Holders: ${object.holders.join(", ")}.` : "";
  return [
    `Locked object ${object.id}: ${object.label}.`,
    `Color ${object.color}, material ${object.material}, size ${object.size}, fill ${object.fill}.${count}${holders}`,
    object.changeRule,
    "Do not change color, material, size, shape or fill during animation.",
  ].join(" ");
}

export function inferLockedObjects(text: string, episode3 = false): LockedProductionObject[] {
  if (episode3 || /dennenboom|oliebol|kerstballen/i.test(text)) return [EPISODE_3_PAPER_BAG];
  if (BAG_WORDS.test(text)) {
    return [{
      id: "story-bag",
      label: "dezelfde tas of zak",
      color: "as first approved appearance",
      material: "as first approved appearance",
      size: "as first approved appearance",
      fill: "as story requires",
      count: 1,
      holders: [],
      changeRule: "Keep the same bag or sack whenever it returns. Do not invent a second bag of another color or size.",
    }];
  }
  return [];
}

export function shotNeedsLockedObject(shot: ObjectContinuityShot, object: LockedProductionObject): boolean {
  const hay = `${shot.id} ${shot.prompt} ${shot.characters.join(" ")}`.toLocaleLowerCase("nl");
  if (object.id === "paper-bag") {
    return /zak|bag|demy|leave|bag-hold|return|cheff-bag|sergio|flashback/.test(hay);
  }
  return BAG_WORDS.test(hay) || shot.characters.some((name) => object.holders.includes(name));
}

export function applyLockedObjectPrompts<T extends ObjectContinuityShot>(shots: T[], objects: LockedProductionObject[]): T[] {
  if (!objects.length) return shots;
  return shots.map((shot) => {
    const needed = objects.filter((object) => shotNeedsLockedObject(shot, object));
    if (!needed.length) return shot;
    const extra = needed.map(lockedObjectPrompt).join(" ");
    if (shot.prompt.includes(`Locked object ${needed[0]!.id}`)) return shot;
    return { ...shot, prompt: `${shot.prompt} ${extra}` };
  });
}

export function objectContinuityQc(shots: ObjectContinuityShot[], objects: LockedProductionObject[]): ObjectContinuityFinding[] {
  if (!objects.length) {
    return [{
      id: "object-continuity",
      stage: "pre_production",
      verdict: "pass",
      note: "Geen terugkerend voorwerp vastgelegd.",
    }];
  }
  const findings: ObjectContinuityFinding[] = [];
  for (const object of objects) {
    const relevant = shots.filter((shot) => shotNeedsLockedObject(shot, object));
    if (!relevant.length) {
      findings.push({
        id: `${object.id}-unused`,
        stage: "pre_production",
        verdict: "needs_human",
        note: `${object.label} is vastgelegd, maar nog aan geen shot gekoppeld.`,
      });
      continue;
    }
    const missing = relevant.filter((shot) => !shot.prompt.includes(`Locked object ${object.id}`));
    if (missing.length) {
      findings.push({
        id: `${object.id}-prompt-lock`,
        stage: "pre_animation",
        verdict: "fail",
        note: `Vaste objectreferentie ontbreekt in: ${missing.map((shot) => shot.id).join(", ")}.`,
      });
    } else {
      findings.push({
        id: `${object.id}-prompt-lock`,
        stage: "pre_animation",
        verdict: "needs_human",
        note: `${object.label} staat in de shotprompts. Kleur, materiaal, formaat, vulling, aantal en houder blijven een kijkcontrole van stilstaand beeld en beweging.`,
      });
    }
    findings.push({
      id: `${object.id}-visual`,
      stage: "final_export",
      verdict: "needs_human",
      note: `Controleer ${object.label} op kleur, materiaal, formaat, aantal, houder en logische verandering. Een prompt alleen is geen goedkeuring.`,
    });
  }
  return findings;
}

export function objectContinuityHoldsAcross(
  before: Pick<LockedProductionObject, "id" | "color" | "material" | "size" | "fill" | "count">,
  after: Pick<LockedProductionObject, "id" | "color" | "material" | "size" | "fill" | "count">,
): boolean {
  return before.id === after.id
    && before.color === after.color
    && before.material === after.material
    && before.size === after.size
    && before.fill === after.fill
    && before.count === after.count;
}
