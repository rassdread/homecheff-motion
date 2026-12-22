/**
 * Customer-chosen freedom for automatic quality repair.
 * Server-side caps stay in force. A new take never deletes a better previous version.
 */

export type RegenFreedomMode = "review_myself" | "smart_repair" | "auto_repair" | "extended_qc" | "custom";

export type RegenFreedomSettings = {
  mode: RegenFreedomMode;
  maxAttemptsPerScene: number;
  maxExtraHc: number;
  autoLocalRepair: boolean;
  paidRepairNeedsApproval: boolean;
};

export const REGEN_FREEDOM_PRESETS: Record<Exclude<RegenFreedomMode, "custom">, RegenFreedomSettings> = {
  review_myself: {
    mode: "review_myself",
    maxAttemptsPerScene: 0,
    maxExtraHc: 0,
    autoLocalRepair: false,
    paidRepairNeedsApproval: true,
  },
  smart_repair: {
    mode: "smart_repair",
    maxAttemptsPerScene: 1,
    maxExtraHc: 40,
    autoLocalRepair: true,
    paidRepairNeedsApproval: true,
  },
  auto_repair: {
    mode: "auto_repair",
    maxAttemptsPerScene: 2,
    maxExtraHc: 80,
    autoLocalRepair: true,
    paidRepairNeedsApproval: false,
  },
  extended_qc: {
    mode: "extended_qc",
    maxAttemptsPerScene: 3,
    maxExtraHc: 120,
    autoLocalRepair: true,
    paidRepairNeedsApproval: false,
  },
};

export function resolveRegenFreedom(input: Partial<RegenFreedomSettings> | null | undefined): RegenFreedomSettings {
  const mode = input?.mode ?? "review_myself";
  if (mode !== "custom") return { ...REGEN_FREEDOM_PRESETS[mode] };
  return {
    mode: "custom",
    maxAttemptsPerScene: clampInt(input?.maxAttemptsPerScene, 0, 4),
    maxExtraHc: clampInt(input?.maxExtraHc, 0, 200),
    autoLocalRepair: input?.autoLocalRepair === true,
    paidRepairNeedsApproval: input?.paidRepairNeedsApproval !== false,
  };
}

export function reserveRepairHc(input: {
  settings: RegenFreedomSettings;
  attemptsUsed: number;
  projectAttemptsUsed: number;
  maxProjectAttempts: number;
  capturedHc: number;
  reservedHc: number;
  requestedHc: number;
  confirmedMaxHc: number;
  uncertain: boolean;
}): { allowed: boolean; reason: string; nextReservedHc: number } {
  const settings = resolveRegenFreedom(input.settings);
  const cap = Math.min(settings.maxExtraHc, input.confirmedMaxHc);
  if (input.uncertain || settings.maxAttemptsPerScene <= 0 || cap <= 0) {
    return { allowed: false, reason: "NEEDS_REVIEW", nextReservedHc: input.reservedHc };
  }
  if (input.attemptsUsed >= settings.maxAttemptsPerScene || input.projectAttemptsUsed >= input.maxProjectAttempts) {
    return { allowed: false, reason: "Het maximum aantal herstelpogingen is bereikt.", nextReservedHc: input.reservedHc };
  }
  if (input.requestedHc <= 0) {
    return { allowed: false, reason: "Er is geen betaald herstelbedrag gereserveerd.", nextReservedHc: input.reservedHc };
  }
  if (input.capturedHc + input.reservedHc + input.requestedHc > cap) {
    return { allowed: false, reason: "Het bevestigde kostenmaximum is bereikt.", nextReservedHc: input.reservedHc };
  }
  return { allowed: true, reason: "Reservering blijft binnen het bevestigde maximum.", nextReservedHc: input.reservedHc + input.requestedHc };
}

export function paidRepairAllowed(input: {
  settings: RegenFreedomSettings;
  attemptsUsed: number;
  extraHcUsed: number;
  confirmedMaxHc: number;
  customerApproved?: boolean;
}): { allowed: boolean; reason: string } {
  const settings = resolveRegenFreedom(input.settings);
  if (settings.maxAttemptsPerScene <= 0 || settings.maxExtraHc <= 0) {
    return { allowed: false, reason: "Automatisch betaald herstel staat uit. Eerst zelf controleren." };
  }
  if (settings.paidRepairNeedsApproval && input.customerApproved !== true) {
    return { allowed: false, reason: "Betaald herstel vraagt eerst toestemming." };
  }
  if (input.attemptsUsed >= settings.maxAttemptsPerScene) {
    return { allowed: false, reason: "Het maximum aantal herstelpogingen voor deze scène is bereikt." };
  }
  if (input.extraHcUsed >= settings.maxExtraHc || input.extraHcUsed >= input.confirmedMaxHc) {
    return { allowed: false, reason: "Het bevestigde kostenmaximum is bereikt." };
  }
  return { allowed: true, reason: "Herstel blijft binnen het gekozen maximum." };
}

export function keepBestVersion<T extends { score: number }>(current: T, candidate: T): T {
  return candidate.score > current.score ? candidate : current;
}

function clampInt(value: number | undefined, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value ?? min)));
}
