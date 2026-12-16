/**
 * Phase 1 claims, split by evidence.
 * A passing unit test is not a visual verification.
 */

export type EvidenceLevel =
  | "data-structure"
  | "algorithm"
  | "unit-tested"
  | "real-assets"
  | "visually-verified"
  | "customer-production"
  | "live-worker";

export const PHASE1_CAPABILITIES = {
  facialRig: ["data-structure", "unit-tested"],
  naturalTransitions: ["algorithm", "unit-tested"],
  jaw: ["algorithm", "unit-tested"],
  listenerMouth: ["algorithm", "unit-tested"],
  selectiveRerender: ["algorithm", "unit-tested"],
} as const satisfies Record<string, readonly EvidenceLevel[]>;

export function hasEvidence(name: keyof typeof PHASE1_CAPABILITIES, level: EvidenceLevel): boolean {
  return (PHASE1_CAPABILITIES[name] as readonly EvidenceLevel[]).includes(level);
}
