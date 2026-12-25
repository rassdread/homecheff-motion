/**
 * One customer request becomes one modular film project.
 * This plans acts, appearances and reuse. It does not start paid generation.
 */

import { planCharacterAppearances, requestedVisualStyle, type CharacterAppearancePlan, type VariantLibraryCharacter } from "@/lib/studio-character-variant-selection";
import { planCinematicTransformation } from "@/lib/studio-cinematic-transformation-plan";
import { planLiveShots } from "@/lib/studio-live-shot-plan";

export type ModularFilmPlan = {
  title: string;
  acts: Array<{ id: string; title: string; sceneIds: string[] }>;
  appearances: CharacterAppearancePlan[];
  shots: ReturnType<typeof planLiveShots>["shots"];
  cinematic: ReturnType<typeof planCinematicTransformation> | null;
  reuseApprovedMasters: true;
  paidGenerationStarted: false;
  customerProjectCount: 1;
};

export function planModularFilmFromRequest(input: {
  messages: string[];
  title?: string | null;
  characters?: VariantLibraryCharacter[];
}): ModularFilmPlan {
  const text = input.messages.join("\n");
  const characters = input.characters ?? [];
  const appearances = planCharacterAppearances({ text, library: characters });
  const live = planLiveShots({ messages: input.messages, title: input.title, characters });
  const transformation = requestedVisualStyle(text) === "transformation";
  const cinematic = transformation
    ? planCinematicTransformation(["animation-to-photoreal", "magic-transformation"], appearances)
    : null;
  const midpoint = Math.max(1, Math.ceil(live.shots.length / 2));
  return {
    title: input.title?.trim() || live.title,
    acts: [
      { id: "act-1", title: "Opening", sceneIds: live.shots.slice(0, midpoint).map((shot) => shot.id) },
      { id: "act-2", title: "Vervolg", sceneIds: live.shots.slice(midpoint).map((shot) => shot.id) },
    ].filter((act) => act.sceneIds.length > 0),
    appearances,
    shots: live.shots,
    cinematic,
    reuseApprovedMasters: true,
    paidGenerationStarted: false,
    customerProjectCount: 1,
  };
}
