/**
 * Turns an existing person detector result into continuity observations.
 * A box is assigned to a character only when that assignment is unique.
 * Several people in one frame stay unmeasured instead of receiving guessed ids.
 */

import type { ObservedCastMember } from "@/lib/exact-frame-continuity";
import { CAST_POSITION_MIN_CONFIDENCE } from "@/lib/exact-frame-continuity";

export type DetectedPersonBox = {
  label: string;
  confidence: number;
  box: { x: number; y: number; width: number; height: number };
};

export function observationsFromPersonDetections(input: {
  characterIds: string[];
  detections: DetectedPersonBox[];
  minConfidence?: number;
}): { members: ObservedCastMember[]; unassignedPersonCount: number } {
  const minimum = input.minConfidence ?? CAST_POSITION_MIN_CONFIDENCE;
  const people = input.detections.filter(
    (detection) =>
      detection.label.trim().toLowerCase() === "person" &&
      detection.confidence >= minimum &&
      detection.box.width > 0 &&
      detection.box.height > 0
  );
  const characterIds = input.characterIds.map((id) => id.trim()).filter(Boolean);
  if (people.length === 1 && characterIds.length === 1) {
    const person = people[0]!;
    const centerX = person.box.x + person.box.width / 2;
    if (centerX >= 0 && centerX <= 1) {
      return {
        members: [
          {
            characterId: characterIds[0]!,
            centerX,
            confidence: person.confidence,
            source: "vision_box",
          },
        ],
        unassignedPersonCount: 0,
      };
    }
  }
  return {
    members: characterIds.map((characterId) => ({ characterId })),
    unassignedPersonCount: people.length,
  };
}

const SUSPECTED_PERSON_FLOOR = 0.35;

export type CrowdFrameAssessment = {
  confirmedPersonCount: number;
  suspectedPersonCount: number;
  expectedCharacterCount: number;
  /** A sub-threshold person is not an identity and is not proof of absence. */
  status: "clear" | "suspected_unidentified_person" | "unassigned_crowd";
};

/**
 * Keeps the identity threshold. People between the suspicion floor and that
 * threshold stay unidentified instead of being discarded as if they were absent.
 */
export function assessCrowdFrame(input: {
  expectedCharacterCount: number;
  detections: DetectedPersonBox[];
  identityConfidence?: number;
  suspicionFloor?: number;
}): CrowdFrameAssessment {
  const identity = input.identityConfidence ?? CAST_POSITION_MIN_CONFIDENCE;
  const floor = input.suspicionFloor ?? SUSPECTED_PERSON_FLOOR;
  const persons = input.detections.filter(
    (detection) => detection.label.trim().toLowerCase() === "person" && detection.box.width > 0
  );
  const confirmedPersonCount = persons.filter((detection) => detection.confidence >= identity).length;
  const suspectedPersonCount = persons.filter(
    (detection) => detection.confidence >= floor && detection.confidence < identity
  ).length;
  const expectedCharacterCount = Math.max(0, input.expectedCharacterCount);
  let status: CrowdFrameAssessment["status"] = "clear";
  if (confirmedPersonCount > 1 || expectedCharacterCount > 1) {
    status = "unassigned_crowd";
  }
  if (
    suspectedPersonCount > 0 ||
    (expectedCharacterCount > 0 && confirmedPersonCount > expectedCharacterCount)
  ) {
    status = "suspected_unidentified_person";
  }
  return { confirmedPersonCount, suspectedPersonCount, expectedCharacterCount, status };
}
