/**
 * Visual treatment stays attached to a character for the whole production.
 * A project may mix realistic people, stylized people, 3D mascots and fictional figures.
 */

export type VisualTreatment = "realistic_human" | "stylized_human" | "mascot_3d" | "fictional";

export type CharacterVisualLock = {
  name: string;
  treatment: VisualTreatment;
  notes: string[];
};

export const EPISODE_3_VISUAL_LOCKS: CharacterVisualLock[] = [
  {
    name: "Sergio",
    treatment: "realistic_human",
    notes: [
      "Recognizable adult man, natural body proportions",
      "Dark-blue half-zip sweater, white shirt collar, dark jeans, white sneakers",
      "No clothing logo, no chef hat, no apron, no powdered sugar, does not eat oliebollen",
    ],
  },
  {
    name: "Demy",
    treatment: "realistic_human",
    notes: [
      "Use the original face photo only",
      "Natural facial proportions, hair in a bun, plain dark work clothes",
      "No cartoon eyes, no doll skin, no Disney interpretation, no speech, no lipsync",
    ],
  },
  { name: "Rasta", treatment: "mascot_3d", notes: ["Keep approved HomeCheff 3D mascot style"] },
  { name: "DESIGNER", treatment: "mascot_3d", notes: ["Keep approved HomeCheff 3D mascot style"] },
  { name: "CHEFF", treatment: "mascot_3d", notes: ["Keep approved HomeCheff 3D mascot style"] },
];

export function visualTreatmentFor(name: string, locks: CharacterVisualLock[] = EPISODE_3_VISUAL_LOCKS): VisualTreatment | null {
  return locks.find((item) => item.name.toLowerCase() === name.toLowerCase())?.treatment ?? null;
}

export function visualTreatmentPrompt(locks: CharacterVisualLock[]): string {
  return locks.map((lock) => {
    if (lock.treatment === "realistic_human") {
      return `${lock.name} stays a realistic human with natural proportions. Do not cartoonize, enlarge the eyes, or convert this person into a mascot. ${lock.notes.join(". ")}.`;
    }
    if (lock.treatment === "mascot_3d") {
      return `${lock.name} stays the approved 3D mascot. Do not convert this character into a photoreal human. ${lock.notes.join(". ")}.`;
    }
    if (lock.treatment === "stylized_human") {
      return `${lock.name} stays a stylized person, not a photoreal photo and not a mascot. ${lock.notes.join(". ")}.`;
    }
    return `${lock.name} stays a fictional character. ${lock.notes.join(". ")}.`;
  }).join(" ");
}

export function cartoonizedRealisticHumanForbidden(treatment: VisualTreatment | null): boolean {
  return treatment === "realistic_human";
}

export function mixedTreatmentsAllowed(locks: CharacterVisualLock[]): boolean {
  return new Set(locks.map((item) => item.treatment)).size >= 1;
}
