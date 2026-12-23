import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { runBilledProviderRoute, withEstimatedCredits } from "@/server/studio-account/studio-billed-route";
import { quoteLockedSpeechCharge } from "@/lib/elevenlabs-audio-pricing";
import { resolveVoiceModelRoute } from "@/lib/studio-voice-model-route";
import { generateCharacterVoicePreview } from "@/server/studio/generate-character-voice-preview";
import { customerFacingVoicePreviewUrl } from "@/lib/studio-customer-facing-media";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) {
    return user;
  }

  const { id } = await context.params;
  let body: {
    language?: string;
    sampleLine?: string;
    voiceProfile?: string;
    characterName?: string;
    previewType?: string;
    modelId?: string;
  } = {};
  try {
    body = (await request.json().catch(() => ({}))) as typeof body;
  } catch {
    body = {};
  }

  const resolvedModel = resolveVoiceModelRoute({
    requestedModelId: typeof body.modelId === "string" ? body.modelId : null,
    characterId: id,
    textLength: body.sampleLine?.trim().length ?? 0,
    language: body.language,
    production: "expressive_dialogue",
  });
  if (!resolvedModel.ok) {
    return NextResponse.json(
      { error: "This speech model is not supported.", code: resolvedModel.reason },
      { status: 400 }
    );
  }
  const quote = quoteLockedSpeechCharge({
    characterCount: body.sampleLine?.trim().length ?? 0,
    modelId: resolvedModel.modelId,
    variants: 1,
  });
  if (quote.chargeHc == null) {
    return NextResponse.json(
      {
        error: "The locked voice price does not cover this preview. No new HC price is active.",
        code: "PRICE_DECISION_REQUIRED",
        quote,
      },
      { status: 422 }
    );
  }

  return runBilledProviderRoute({
    storage: { kind: "none" },
    user,
    actionType: "voice_generation",
    relatedJobId: id,
    execute: () =>
      generateCharacterVoicePreview({
        characterId: id,
        ownerId: user.id,
        language: body.language,
        sampleLine: body.sampleLine,
        voiceProfile: body.voiceProfile,
        characterName: body.characterName,
        previewType: body.previewType,
        modelId: resolvedModel.modelId,
      }),
    isFailure: (result) => "error" in result,
    skipCapture: (result) => !("error" in result) && result.cacheHit === true,
    onSuccess: (result, estimatedCredits) => {
      if ("error" in result) {
        return NextResponse.json(
          { error: result.error.message, code: result.error.code },
          { status: result.error.httpStatus }
        );
      }
      return NextResponse.json(
        withEstimatedCredits(
          {
            ok: true,
            audioUrl: customerFacingVoicePreviewUrl(result.audioUrl),
            durationSeconds: result.durationSeconds,
            provider: result.provider,
            cacheHit: result.cacheHit,
          },
          estimatedCredits
        )
      );
    },
  });
}
