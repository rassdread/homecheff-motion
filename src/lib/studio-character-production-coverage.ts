/**
 * Production-route coverage for the central character resolver.
 * A new route that generates character media must appear here and import the resolver or lock.
 */

export type CoverageVerification =
  | "SOFTWARE_VERIFIED"
  | "PROMPT_VERIFIED"
  | "PROVIDER_REQUEST_VERIFIED"
  | "MEDIA_VERIFIED"
  | "MANUAL_REVIEW_REQUIRED"
  | "PROVEN_FAIL"
  | "INCONCLUSIVE"
  | "UNMEASURED";

export type ProductionRouteCoverage = {
  route: string;
  entryPoint: string;
  sourceFile: string;
  resolver: string;
  locks: string;
  references: string;
  provider: string;
  providerRequest: string;
  capabilities: string;
  missing: string;
  regressionTest: string;
  verification: CoverageVerification;
};

export const CHARACTER_RESOLVER_IMPORT = /studio-character-resolver|studio-character-production-lock|ensureCharacterLockOnPrompt|productionLockPromptForCharacters|resolveProductionCharacter|characterMotionInstruction/;

export const PRODUCTION_ROUTE_COVERAGE: ProductionRouteCoverage[] = [
  {
    route: "Studio AI-chat / live production",
    entryPoint: "POST /api/studio/customer-production",
    sourceFile: "src/server/studio/customer-live-production.ts",
    resolver: "resolveShotCharacterIds + resolveProductionCharacter",
    locks: "identity, clothing, accessories, appearance, voiceLock",
    references: "canonical portrait + approved prior plate",
    provider: "OpenAI gpt-image-2, Vidu, ElevenLabs",
    providerRequest: "portrait bytes + lock prompt; Vidu gets plate only",
    capabilities: "image edit refs yes; img2video one start image",
    missing: "Vidu cannot take extra identity refs",
    regressionTest: "studio-fase573d.test.ts",
    verification: "SOFTWARE_VERIFIED",
  },
  {
    route: "Generic live planner",
    entryPoint: "planGenericLiveShots",
    sourceFile: "src/lib/studio-live-generic-plan.ts",
    resolver: "buildCharacterProductionLock",
    locks: "canonical clothing and identity prompt",
    references: "planned, loaded later by live production",
    provider: "none at plan time",
    providerRequest: "prompt only",
    capabilities: "n/a",
    missing: "stored clothing applied at plate time",
    regressionTest: "studio-fase573c.test.ts",
    verification: "PROMPT_VERIFIED",
  },
  {
    route: "Storyboard scene image",
    entryPoint: "generateStudioSceneImage",
    sourceFile: "src/server/studio/studio-scene-image-service.ts",
    resolver: "ensureCharacterLockOnPrompt",
    locks: "central lock appended to UPC and fallback prompts",
    references: "UPC still adapter refs",
    provider: "scene image provider",
    providerRequest: "assembled prompt + lock",
    capabilities: "provider-dependent",
    missing: "pixel continuity unmeasured until a new still exists",
    regressionTest: "studio-fase573d.test.ts",
    verification: "SOFTWARE_VERIFIED",
  },
  {
    route: "Storyboard fallback prompt",
    entryPoint: "buildSceneImageGenerationPrompt",
    sourceFile: "src/lib/studio-scene-image-prompt.ts",
    resolver: "productionLockPromptForCharacters",
    locks: "memory clothing, accessories, appearance",
    references: "character reference lines",
    provider: "none at prompt time",
    providerRequest: "prompt",
    capabilities: "n/a",
    missing: "",
    regressionTest: "studio-fase573c.test.ts",
    verification: "PROMPT_VERIFIED",
  },
  {
    route: "UPC orchestrator",
    entryPoint: "buildProductionInstructionsForScene",
    sourceFile: "src/lib/studio-production-prompt-orchestrator.ts",
    resolver: "productionLockPromptForCharacters",
    locks: "identity section uses central lock",
    references: "UPC reference accounting",
    provider: "none at prompt time",
    providerRequest: "assembledPrompt",
    capabilities: "n/a",
    missing: "",
    regressionTest: "studio-fase573d.test.ts",
    verification: "PROMPT_VERIFIED",
  },
  {
    route: "Creative preset / photo-to-video",
    entryPoint: "POST /api/studio/creative-production",
    sourceFile: "src/app/api/studio/creative-production/route.ts",
    resolver: "characterMotionInstruction",
    locks: "production lock in motion instruction",
    references: "character portraits",
    provider: "Vidu / image edit",
    providerRequest: "motion prompt + start image",
    capabilities: "img2video one start image",
    missing: "pixel continuity unmeasured",
    regressionTest: "studio-fase573c.test.ts",
    verification: "PROMPT_VERIFIED",
  },
  {
    route: "Character variant creation",
    entryPoint: "prepareInheritedStyleVariant",
    sourceFile: "src/server/studio/studio-character-style-variant.ts",
    resolver: "inheritCharacterLocks + stampParentCharacterId",
    locks: "copied from original; parent ID stored",
    references: "original portrait reused until paid conversion",
    provider: "none",
    providerRequest: "no paid call",
    capabilities: "n/a",
    missing: "paid portrait conversion stays off",
    regressionTest: "studio-fase573d.test.ts",
    verification: "SOFTWARE_VERIFIED",
  },
  {
    route: "Customer look order",
    entryPoint: "runCustomerLookOrder",
    sourceFile: "src/server/studio/customer-image-order.ts",
    resolver: "productionLockPromptForCharacters",
    locks: "lock appended to KEEP prompt",
    references: "source still",
    provider: "OpenAI image edit",
    providerRequest: "edit prompt + source bytes",
    capabilities: "no input_fidelity",
    missing: "paid look order stays gated",
    regressionTest: "studio-fase573d.test.ts",
    verification: "SOFTWARE_VERIFIED",
  },
  {
    route: "Customer scene plates",
    entryPoint: "runScenePlate",
    sourceFile: "src/server/studio/customer-scene-plates.ts",
    resolver: "productionLockPromptForCharacters",
    locks: "series lock appended",
    references: "local portrait files",
    provider: "OpenAI image edit/generate",
    providerRequest: "prompt + refs",
    capabilities: "multi-reference edit",
    missing: "paid plates stay gated",
    regressionTest: "studio-fase573d.test.ts",
    verification: "SOFTWARE_VERIFIED",
  },
  {
    route: "Comedy / directed dialogue plates",
    entryPoint: "renderComedyPlateStill",
    sourceFile: "src/server/studio/comedy-plate-sources.ts",
    resolver: "productionLockPromptForCharacters",
    locks: "loaded CHEFF/Rasta locks",
    references: "canonical portrait + continuity still",
    provider: "scene image provider",
    providerRequest: "prompt + refs",
    capabilities: "provider refs",
    missing: "paid comedy generation stays gated",
    regressionTest: "studio-fase573d.test.ts",
    verification: "SOFTWARE_VERIFIED",
  },
  {
    route: "Gated plate repair",
    entryPoint: "produceGatedPlate",
    sourceFile: "src/server/studio/customer-live-production.ts",
    resolver: "productionLockPromptForCharacters",
    locks: "lock appended to repair prompt",
    references: "supplied refs",
    provider: "OpenAI image edit",
    providerRequest: "prompt + refs",
    capabilities: "no input_fidelity",
    missing: "",
    regressionTest: "studio-fase573c.test.ts",
    verification: "SOFTWARE_VERIFIED",
  },
  {
    route: "Cinematic transformation",
    entryPoint: "planCinematicTransformation",
    sourceFile: "src/lib/studio-cinematic-transformation-plan.ts",
    resolver: "productionLockPromptForCharacters",
    locks: "characterLockRequired plus lock prompt",
    references: "planned only",
    provider: "none",
    providerRequest: "no paid call",
    capabilities: "n/a",
    missing: "paid cinematic film waits for a successful regular trial",
    regressionTest: "studio-fase573d.test.ts",
    verification: "SOFTWARE_VERIFIED",
  },
  {
    route: "Voice-over / lipsync",
    entryPoint: "resolveLiveVoice + lipsyncAllowed",
    sourceFile: "src/lib/studio-live-voice.ts",
    resolver: "character ID / parent ID for official voices",
    locks: "voiceLock and official binding",
    references: "speaker face crop",
    provider: "ElevenLabs, Vidu lipsync",
    providerRequest: "voiceId + model; lipsync gets crop",
    capabilities: "lipsync has no wardrobe input",
    missing: "offset UNMEASURED without mouth-frame measurement",
    regressionTest: "studio-fase573d.test.ts",
    verification: "UNMEASURED",
  },
  {
    route: "Montage / end card / logo",
    entryPoint: "finishLiveMontage",
    sourceFile: "src/server/studio/live-montage-job.ts",
    resolver: "official overlay, not generative logo",
    locks: "brand overlay",
    references: "logo-lockup.png",
    provider: "FFmpeg",
    providerRequest: "graphic layer",
    capabilities: "overlay",
    missing: "clean end-card pixels need a new plate",
    regressionTest: "studio-fase573c.test.ts",
    verification: "MANUAL_REVIEW_REQUIRED",
  },
  {
    route: "Follow-up chat commands",
    entryPoint: "planChatDirectorTurn",
    sourceFile: "src/lib/studio-chat-director.ts",
    resolver: "reuse existing media and locks",
    locks: "unchanged unless the customer asks",
    references: "existing approved media",
    provider: "none for music/subtitle follow-ups",
    providerRequest: "no new generation",
    capabilities: "n/a",
    missing: "",
    regressionTest: "studio-fase573d.test.ts",
    verification: "SOFTWARE_VERIFIED",
  },
];

export function coverageSourceFiles(): string[] {
  return [...new Set(PRODUCTION_ROUTE_COVERAGE.map((row) => row.sourceFile))];
}
