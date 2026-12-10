/**
 * Filter Motion handoff scenes for production batch execution.
 */

import type { MotionHandoffPayload } from "@/types/motion-handoff-payload";

export function filterMotionHandoffBySceneIndices(
  payload: MotionHandoffPayload,
  sceneIndices: number[]
): MotionHandoffPayload {
  const sorted = [...payload.scenes].sort((a, b) => a.order - b.order);
  const indexSet = new Set(sceneIndices.filter((i) => Number.isInteger(i) && i >= 0));
  const filtered = sorted.filter((_, index) => indexSet.has(index));
  const kept = sorted.map((_, index) => index).filter((index) => indexSet.has(index));
  const joins = payload.castContinuityJoins;
  const castContinuityJoins = Array.isArray(joins)
    ? kept.slice(0, -1).map((start, offset) => {
        const end = kept[offset + 1];
        return end === start + 1 ? (joins[start] ?? null) : null;
      })
    : joins;
  return {
    ...payload,
    scenes: filtered.map((scene, order) => ({ ...scene, order })),
    castContinuityJoins,
  };
}
