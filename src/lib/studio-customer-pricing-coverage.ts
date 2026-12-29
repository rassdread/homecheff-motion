/**
 * Complete customer pricing coverage.
 * Every reachable customer action needs one explicit class.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { STUDIO_INTRO_HC_CATALOG, STUDIO_INTRO_PRESET_HC } from "@/lib/studio-intro-pricing-catalog";
import { activeActionHc, activePresetHc } from "@/lib/studio-production-price-catalog";
import { quoteLiveCustomerProduction } from "@/lib/studio-live-customer-quote";
import { customerChatBudgetFor } from "@/lib/studio-customer-chat-budget";
import { STUDIO_ACTION_TYPES } from "@/server/studio-account/studio-action-cost-registry";
import {
  STUDIO_TO_CENTRAL_HC_ACTION,
  studioActionToCentralHcAction,
} from "@/server/studio-account/studio-central-hc-spend-policy";

export type CustomerPriceClass =
  | "zero_hc"
  | "chat_budget"
  | "paid"
  | "bundle"
  | "unavailable";

export type CustomerActionClassification = {
  action: string;
  classification: CustomerPriceClass;
  hc: number | null;
  reason: string;
};

const INTRO_ENV = { ...process.env, STUDIO_INTRO_PRICING_V567C: "on" };

const CHAT_BUDGET_ACTIONS = new Set(["assistant_interpret", "customer_interpretation", "prompt_improvement", "voice_suggestion", "music_suggestion"]);
const BUNDLE_ACTIONS = new Set(["studio_orchestrator_production", "studio_live_production"]);
const UNAVAILABLE_ACTIONS = new Set([
  "business-series-guest",
]);

const BILLING_MARKERS = [
  "runBilledProviderRoute",
  "billProviderAction",
  "withStudioCreditGate",
  "requireStudioCredits",
  "runAudioGenerationJobRoute",
  "reserveCentralHc",
  "reserveLiveCustomerHc",
  "reserveCustomerLlmBudget",
];

const PROVIDER_MARKERS = [
  "api.openai.com",
  "api.elevenlabs.io",
  "api.replicate.com",
  "generativelanguage.googleapis.com",
  "vision.googleapis.com",
  "OPENAI_API_KEY",
  "ELEVENLABS",
  "GEMINI_API_KEY",
  "detectTextBlocksFromImageUrl",
  "interpretAssistantRequestWithLlm",
];

const SPECIAL_ROUTES: Record<string, CustomerActionClassification> = {
  "src/app/api/assistant/interpret/route.ts": {
    action: "assistant_interpret",
    classification: "chat_budget",
    hc: 0,
    reason: "Assistant LLM interpretation uses the existing chat budget and does not debit HC.",
  },
  "src/app/api/studio/customer-interpretation/route.ts": {
    action: "customer_interpretation",
    classification: "chat_budget",
    hc: 0,
    reason: "Studio chat uses the existing chat budget and does not debit HC.",
  },
  "src/app/api/studio/customer-production/route.ts": {
    action: "studio_live_production",
    classification: "bundle",
    hc: 0,
    reason: "Live production holds the sum of already priced shot steps.",
  },
  "src/app/api/studio/customer-image-order/route.ts": {
    action: "customer_image_order",
    classification: "unavailable",
    hc: null,
    reason: "General customers are blocked from this unpriced look-order path.",
  },
  "src/app/api/studio/customer-speech-order/route.ts": {
    action: "customer_speech_order",
    classification: "unavailable",
    hc: null,
    reason: "Speech-order playback stays on the local test owner path.",
  },
  "src/app/api/studio/gemini-edit/route.ts": {
    action: "gemini_edit_trial",
    classification: "unavailable",
    hc: null,
    reason: "Gemini hair-edit trials are not a customer catalog action.",
  },
  "src/app/api/studio/gemini-scene/route.ts": {
    action: "gemini_scene_trial",
    classification: "unavailable",
    hc: null,
    reason: "Gemini scene trials are not a customer catalog action.",
  },
  "src/app/api/studio/gemini-plant/route.ts": {
    action: "gemini_plant_trial",
    classification: "unavailable",
    hc: null,
    reason: "Gemini plant trials are not a customer catalog action.",
  },
  "src/app/api/studio/gemini-opening/route.ts": {
    action: "gemini_opening_trial",
    classification: "unavailable",
    hc: null,
    reason: "Gemini opening trials are not a customer catalog action.",
  },
  "src/app/api/studio/layer-trial/route.ts": {
    action: "layer_trial",
    classification: "unavailable",
    hc: null,
    reason: "Layer trials stay on the local owner path.",
  },
  "src/app/api/studio/voice-library/preview/route.ts": {
    action: "voice_library_preview",
    classification: "zero_hc",
    hc: 0,
    reason: "Fetching an existing shared-voice preview URL is not a new generation.",
  },
};

export function classifyCustomerAction(action: string, env: NodeJS.ProcessEnv = INTRO_ENV): CustomerActionClassification {
  if (UNAVAILABLE_ACTIONS.has(action)) {
    return { action, classification: "unavailable", hc: null, reason: "No customer route exposes this action." };
  }
  if (CHAT_BUDGET_ACTIONS.has(action)) {
    return { action, classification: "chat_budget", hc: 0, reason: "Included in the existing AI chat budget." };
  }
  if (action === "montage_local") {
    return { action, classification: "zero_hc", hc: 0, reason: "Local work using existing material; no provider action." };
  }
  if (BUNDLE_ACTIONS.has(action)) {
    return { action, classification: "bundle", hc: 0, reason: "Bundle of already priced production steps." };
  }
  const mapped = studioActionToCentralHcAction(action) ?? action;
  const hc = activeActionHc(action, env) ?? activeActionHc(mapped, env);
  if (hc == null) {
    return { action, classification: "paid", hc: null, reason: "No central HC price." };
  }
  if (hc === 0) {
    return { action, classification: "zero_hc", hc: 0, reason: "Local or included work." };
  }
  return { action, classification: "paid", hc, reason: "Paid provider action with a central HC price." };
}

function walkRoutes(dir: string, found: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walkRoutes(path, found);
    else if (name === "route.ts") found.push(path);
  }
  return found;
}

const KNOWN_ACTIONS = new Set<string>([
  ...STUDIO_ACTION_TYPES,
  ...Object.keys(STUDIO_TO_CENTRAL_HC_ACTION),
  ...Object.keys(STUDIO_INTRO_HC_CATALOG),
  "motion_render",
  "vision_analysis",
  "fusion_render",
  "studio_live_production",
  "customer_interpretation",
]);

function extractActions(source: string): string[] {
  const found = new Set<string>();
  const literal = /(?:actionType|action):\s*["']([a-z0-9_]+)["']/g;
  let match: RegExpExecArray | null;
  while ((match = literal.exec(source))) {
    if (KNOWN_ACTIONS.has(match[1]!)) found.add(match[1]!);
  }
  if (source.includes("mapAssetKindToActionType")) {
    found.add("character_generation");
    found.add("location_generation");
    found.add("prop_generation");
    found.add("scene_generation");
  }
  if (source.includes("mapPublishFormatToActionType")) {
    found.add("publish_photo_story");
    found.add("publish_slideshow");
    found.add("publish_voice_message");
    found.add("publish_poster_export");
    found.add("publish_mp4_export");
  }
  if (source.includes("resolveFusionRenderActionType") || source.includes("FUSION_RENDER_ACTION_TYPE")) {
    found.add("fusion_render");
    found.add("image_generation");
  }
  if (source.includes("translation_export")) found.add("translation_export");
  return [...found];
}

export type CustomerRouteCoverage = {
  route: string;
  actions: string[];
  billed: boolean;
  provider: boolean;
  classifications: CustomerActionClassification[];
};

export function scanCustomerPricingCoverage(root = process.cwd()): {
  routes: CustomerRouteCoverage[];
  actions: CustomerActionClassification[];
  unpriced: string[];
  presets: Array<{ id: string; hc: number | null; classification: CustomerPriceClass }>;
} {
  const apiRoot = join(root, "src/app/api");
  const routes: CustomerRouteCoverage[] = [];
  const actionMap = new Map<string, CustomerActionClassification>();

  for (const abs of walkRoutes(apiRoot)) {
    const route = abs.slice(root.length + 1);
    if (route.includes("/api/admin/")) continue;
    const source = readFileSync(abs, "utf8");
    const special = SPECIAL_ROUTES[route];
    const actions = special ? [special.action] : extractActions(source);
    const billed = BILLING_MARKERS.some((marker) => source.includes(marker));
    const provider = PROVIDER_MARKERS.some((marker) => source.includes(marker));
    const classifications = special
      ? [special]
      : actions.map((action) => classifyCustomerAction(action));
    if (classifications.length === 0 && (billed || provider) && !route.includes("/media/") && !route.includes("download")) {
      classifications.push({
        action: route,
        classification: "paid",
        hc: null,
        reason: "Provider or billing route without a classified action.",
      });
    }
    for (const row of classifications) actionMap.set(row.action, row);
    routes.push({ route, actions, billed, provider, classifications });
  }

  for (const action of Object.keys(STUDIO_TO_CENTRAL_HC_ACTION)) {
    if (!actionMap.has(action)) actionMap.set(action, classifyCustomerAction(action));
  }
  for (const action of STUDIO_ACTION_TYPES) {
    if (!actionMap.has(action)) actionMap.set(action, classifyCustomerAction(action));
  }
  for (const action of Object.keys(STUDIO_INTRO_HC_CATALOG)) {
    if (!actionMap.has(action)) actionMap.set(action, classifyCustomerAction(action));
  }

  const live = quoteLiveCustomerProduction([{ seconds: 5, speech: "Hallo", lipsync: true }], { music: true, sfx: 1 }, INTRO_ENV);
  actionMap.set("studio_live_production", {
    action: "studio_live_production",
    classification: live.priced ? "bundle" : "unavailable",
    hc: live.priced ? 0 : null,
    reason: "Live production quote sums already priced steps.",
  });

  const presets = Object.keys(STUDIO_INTRO_PRESET_HC).map((id) => {
    const hc = activePresetHc(id, INTRO_ENV);
    if (id === "business-series-guest" || hc == null) {
      return { id, hc: null, classification: "unavailable" as const };
    }
    return { id, hc, classification: "bundle" as const };
  });

  const unpriced = [...actionMap.values()]
    .filter((row) => {
      if (row.classification === "unavailable" || row.classification === "chat_budget" || row.classification === "bundle") {
        return false;
      }
      if (row.classification === "zero_hc") return row.hc !== 0;
      return row.hc == null || row.hc <= 0;
    })
    .map((row) => row.action);

  const reachableUnpriced = routes.flatMap((route) =>
    route.classifications
      .filter((row) => {
        if (row.classification === "unavailable" || row.classification === "chat_budget" || row.classification === "bundle" || row.classification === "zero_hc") {
          return false;
        }
        return row.hc == null;
      })
      .map((row) => `${route.route}:${row.action}`),
  );

  void customerChatBudgetFor("creator");

  return {
    routes,
    actions: [...actionMap.values()].sort((a, b) => a.action.localeCompare(b.action)),
    unpriced: [...new Set([...unpriced, ...reachableUnpriced])],
    presets,
  };
}

export function publicPricingMentionsClosedRates(pageSource: string): boolean {
  return (
    pageSource.includes('activeActionHc("ocr_scan")') &&
    pageSource.includes('activeActionHc("assistant_interpret")') &&
    pageSource.includes('activeActionHc("ai_analysis")') &&
    pageSource.includes('activeActionHc("fusion_render")')
  );
}
