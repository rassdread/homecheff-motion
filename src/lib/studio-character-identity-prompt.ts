import type { CharacterIdentityTimeline } from "@/types/studio-character-consistency";

/**
 * V17: stronger identity constraints when drift was detected for a character.
 */
export function buildCharacterIdentityDriftPromptLines(
  timelines: CharacterIdentityTimeline[]
): string[] {
  const lines: string[] = [];
  for (const timeline of timelines) {
    const needsStrict =
      (timeline.averageScore !== null && timeline.averageScore < 80) ||
      timeline.warningCount > 0 ||
      (timeline.worstScore !== null && timeline.worstScore < 70);

    if (!needsStrict) {
      continue;
    }

    if (timeline.role === "human") {
      lines.push(
        `Strictly preserve ${timeline.name} as the same photorealistic person. Keep their own face, hair, body and clothing. Do not dress them as a mascot or copy another character's outfit.`
      );
    } else {
      lines.push(
        `Strictly preserve ${timeline.name}'s own face, body, clothing and accessories. Do not copy clothing, hats or accessories from other characters.`
      );
    }

    if (timeline.worstSceneOrder !== null && timeline.worstScore !== null && timeline.worstScore < 65) {
      lines.push(
        `Recover ${timeline.name} identity — previous drift detected around scene ${timeline.worstSceneOrder + 1}.`
      );
    }
  }
  return [...new Set(lines)];
}
