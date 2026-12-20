/**
 * Who speaks, who is visible, and who performs each action.
 * Picture prompts are built from this binding so a later audio edit cannot swap people.
 */

export type CharacterActionBinding = {
  speaker: string | null;
  visible: string[];
  actor: string | null;
  holds: Record<string, string>;
  looksAt: Record<string, string>;
  enters: string[];
  reacts: string[];
  eating: string[];
  voiceName: string | null;
};

export function emptyBinding(): CharacterActionBinding {
  return {
    speaker: null,
    visible: [],
    actor: null,
    holds: {},
    looksAt: {},
    enters: [],
    reacts: [],
    eating: [],
    voiceName: null,
  };
}

export function bindingPrompt(binding: CharacterActionBinding): string {
  const holds = Object.entries(binding.holds).map(([name, item]) => `${name} holds ${item}`);
  const looks = Object.entries(binding.looksAt).map(([name, target]) => `${name} looks at ${target}`);
  return [
    binding.speaker ? `Speaker on camera: ${binding.speaker}. Only this person may mouth the spoken line.` : "No on-camera speaker. Mouths stay closed.",
    binding.visible.length ? `Visible characters: ${binding.visible.join(", ")}.` : "No person on screen.",
    binding.actor ? `The action is performed by ${binding.actor}.` : "",
    holds.length ? holds.join(". ") + "." : "",
    looks.length ? looks.join(". ") + "." : "",
    binding.enters.length ? `Entering: ${binding.enters.join(", ")}.` : "",
    binding.reacts.length ? `Reacting: ${binding.reacts.join(", ")}.` : "",
    binding.eating.length
      ? `Only ${binding.eating.join(", ")} may be eating. Everyone else has an empty mouth and no food on the face.`
      : "Nobody is eating. No powdered sugar on anyone who is not the guilty eater.",
    binding.voiceName ? `Voice identity: ${binding.voiceName}.` : "",
  ].filter(Boolean).join(" ");
}

export function speakerMustBeVisible(binding: CharacterActionBinding): boolean {
  if (!binding.speaker) return true;
  return binding.visible.some((name) => name.toLocaleLowerCase("nl") === binding.speaker!.toLocaleLowerCase("nl"));
}

export function eatingIsExclusive(binding: CharacterActionBinding, guilty: string): boolean {
  return binding.eating.length === 1 && binding.eating[0] === guilty;
}
