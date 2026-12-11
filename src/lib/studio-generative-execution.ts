/**
 * Orders an approved quote onto the existing voice, motion, lipsync, and montage services.
 * The default call does not execute those services.
 */

import { executeLipSync } from "@/server/lipsync/execute-lipsync";
import { generateStoryboardVoice } from "@/server/studio/generate-storyboard-voice";
import { createViduMotionAdapter } from "@/server/studio-generation/vidu-motion-adapter";
import { applySharedTimelineToMergedVideo } from "@/server/instant-premium/apply-shared-timeline";
import type { GenerativeQuoteLine } from "@/lib/studio-generative-chat";
import { COMEDY_QUOTE_MAX_HC } from "@/lib/studio-generative-chat";
import { allowPaidStep, assembleComedyMontage, type ComedyMontagePlan } from "@/lib/studio-generative-montage";

/** The customer route reads this. It stays closed until a separate approval opens it. */
export const GENERATIVE_PROVIDER_EXECUTION_OPEN = false;

export const GENERATIVE_SERVICES = {
  voice: generateStoryboardVoice,
  motion: createViduMotionAdapter,
  lipsync: executeLipSync,
  picture: assembleComedyMontage,
  montage: applySharedTimelineToMergedVideo,
} as const;

export type GenerativeExecutionStep = {
  id: string;
  kind: "voice" | "music" | "motion" | "lipsync" | "timeline" | "montage" | "export" | "editor";
  service: keyof typeof GENERATIVE_SERVICES | "music_generation" | "timeline" | "export_registration" | "editor_open";
  dependsOn: string[];
  spokenText: string | null;
  durationSeconds: number | null;
  hc: number;
};

export type StepResult = {
  audioUrl?: string;
  videoUrl?: string;
  exportUrl?: string;
  durationSeconds?: number;
  montage?: ComedyMontagePlan;
};

export type GenerativeRunners = {
  voice: (step: GenerativeExecutionStep) => Promise<StepResult>;
  music: (step: GenerativeExecutionStep) => Promise<StepResult>;
  motion: (step: GenerativeExecutionStep, voiceSeconds: number | null) => Promise<StepResult>;
  lipsync: (step: GenerativeExecutionStep, audioUrl: string) => Promise<StepResult>;
  montage: (step: GenerativeExecutionStep) => Promise<StepResult>;
};

const SERVICE_FOR_ACTION: Record<string, GenerativeExecutionStep["kind"]> = {
  voice_generation: "voice",
  music_generation: "music",
  motion_render_5s_720p_turbo: "motion",
  lipsync_talking_avatar: "lipsync",
};

export function buildGenerativeExecutionSteps(lines: GenerativeQuoteLine[]): GenerativeExecutionStep[] {
  const steps: GenerativeExecutionStep[] = [];
  for (const line of lines) {
    if (line.reuse || line.hc == null || line.requests < 1) continue;
    const kind = SERVICE_FOR_ACTION[line.action];
    if (!kind) continue;
    steps.push({
      id: line.id,
      kind,
      service:
        kind === "voice" ? "voice"
        : kind === "music" ? "music_generation"
        : kind === "motion" ? "motion"
        : "lipsync",
      dependsOn: line.dependsOn,
      spokenText: line.spokenText,
      durationSeconds: line.billedSeconds ?? line.durationSeconds,
      hc: line.hc ?? 0,
    });
  }
  const mediaIds = steps.map((step) => step.id);
  steps.push(
    {
      id: "timeline",
      kind: "timeline",
      service: "timeline",
      dependsOn: mediaIds,
      spokenText: null,
      durationSeconds: null,
      hc: 0,
    },
    {
      id: "montage",
      kind: "montage",
      service: "montage",
      dependsOn: ["timeline"],
      spokenText: null,
      durationSeconds: null,
      hc: 0,
    },
    {
      id: "export",
      kind: "export",
      service: "export_registration",
      dependsOn: ["montage"],
      spokenText: null,
      durationSeconds: null,
      hc: 0,
    },
    {
      id: "editor",
      kind: "editor",
      service: "editor_open",
      dependsOn: ["export"],
      spokenText: null,
      durationSeconds: null,
      hc: 0,
    }
  );
  return steps;
}

function nextMotionSeconds(voiceSeconds: number | null, planned: number | null): number | null {
  if (voiceSeconds == null) return planned;
  return Math.ceil(voiceSeconds / 5) * 5;
}

export async function dispatchApprovedProduction(input: {
  quoteId: string;
  approvalId: string | null;
  /** Closed on the customer route. Tests pass stubs with this set. */
  execute: boolean;
  steps: GenerativeExecutionStep[];
  lines?: GenerativeQuoteLine[];
  runners: GenerativeRunners;
  completed?: Record<string, StepResult>;
  maxHc?: number;
}): Promise<{
  status: "AWAITING_FINANCIAL_APPROVAL" | "STARTED" | "REUSED" | "QUOTE_CAP_EXCEEDED";
  started: boolean;
  providerCalls: number;
  order: string[];
  results: Record<string, StepResult>;
}> {
  if (!input.execute || input.approvalId !== input.quoteId) {
    return {
      status: "AWAITING_FINANCIAL_APPROVAL",
      started: false,
      providerCalls: 0,
      order: input.steps.map((step) => step.id),
      results: {},
    };
  }

  const maxHc = input.maxHc ?? COMEDY_QUOTE_MAX_HC;
  const results: Record<string, StepResult> = {};
  const order: string[] = [];
  const pending = [...input.steps];
  let spentHc = 0;
  let providerCalls = 0;
  let guard = 0;
  while (pending.length > 0) {
    guard += 1;
    if (guard > pending.length + input.steps.length) {
      throw new Error("GENERATIVE_DEPENDENCY_CYCLE");
    }
    const readyIndex = pending.findIndex((step) =>
      step.dependsOn.every((id) => results[id] != null || !input.steps.some((candidate) => candidate.id === id))
    );
    if (readyIndex < 0) throw new Error("GENERATIVE_DEPENDENCY_UNRESOLVED");
    const step = pending.splice(readyIndex, 1)[0];
    if (!step) break;
    const prior = input.completed?.[step.id];
    const gate = allowPaidStep({
      spentHc,
      stepHc: step.hc,
      maxHc,
      alreadyRequested: prior != null,
    });
    if (!gate.ok && gate.code === "QUOTE_CAP_EXCEEDED") {
      return {
        status: "QUOTE_CAP_EXCEEDED",
        started: false,
        providerCalls,
        order,
        results,
      };
    }
    if (!gate.ok && prior) {
      results[step.id] = prior;
      order.push(step.id);
      continue;
    }
    if (step.hc > 0) {
      spentHc += step.hc;
      providerCalls += 1;
    }
    order.push(step.id);
    if (step.kind === "voice") {
      results[step.id] = await input.runners.voice(step);
    } else if (step.kind === "music") {
      results[step.id] = await input.runners.music(step);
    } else if (step.kind === "motion") {
      const voiceSeconds = step.dependsOn
        .map((id) => results[id]?.durationSeconds)
        .filter((value): value is number => value != null)
        .reduce((sum, value) => sum + value, 0);
      results[step.id] = await input.runners.motion(
        step,
        nextMotionSeconds(voiceSeconds > 0 ? voiceSeconds : null, step.durationSeconds)
      );
    } else if (step.kind === "lipsync") {
      const audioUrl = step.dependsOn.map((id) => results[id]?.audioUrl).find((url) => url);
      if (!audioUrl) throw new Error("LIPSYNC_WITHOUT_VOICE");
      results[step.id] = await input.runners.lipsync(step, audioUrl);
    } else if (step.kind === "timeline" && input.lines) {
      const montage = assembleComedyMontage({ lines: input.lines, results });
      if (montage.unusedPricedIds.length > 0) {
        throw new Error(`PRICED_RESULT_UNUSED:${montage.unusedPricedIds.join(",")}`);
      }
      const finished = await input.runners.montage(step);
      results[step.id] = { ...finished, montage };
    } else {
      results[step.id] = await input.runners.montage(step);
    }
  }

  return {
    status: providerCalls > 0 ? "STARTED" : "REUSED",
    started: providerCalls > 0,
    providerCalls,
    order,
    results,
  };
}
