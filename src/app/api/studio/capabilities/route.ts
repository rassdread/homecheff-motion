import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { planUniversalDirectorTurn, discoverUniversalDirector } from "@/lib/studio-universal-director";
import { capabilityInventoryCounts, listStudioCapabilities } from "@/lib/studio-universal-capability-registry";
import { executeRegisteredStudioCapability } from "@/server/studio/studio-capability-executor";
import { presentForDirectorPlan } from "@/server/studio/director-plan-present";

export const runtime = "nodejs";

export async function GET() {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  return NextResponse.json({
    ok: true,
    capabilities: listStudioCapabilities(),
    discovered: discoverUniversalDirector(),
    counts: capabilityInventoryCounts(),
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
  });
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = await request.json().catch(() => null) as {
    message?: string;
    capabilityId?: string;
    confirmed?: boolean;
    assetIds?: string[];
    audioAssetId?: string | null;
    musicAssetId?: string | null;
    sfxAssetId?: string | null;
    prompt?: string;
    text?: string;
    characterId?: string;
    consentConfirmed?: boolean;
    projectId?: string;
    voiceId?: string;
    present?: Record<string, unknown>;
  } | null;
  if (body?.capabilityId) {
    try {
      const result = await executeRegisteredStudioCapability({
        ownerId: user.id,
        user,
        capabilityId: body.capabilityId,
        confirmed: body.confirmed === true,
        assetIds: body.assetIds,
        audioAssetId: body.audioAssetId,
        musicAssetId: body.musicAssetId,
        sfxAssetId: body.sfxAssetId,
        message: body.message,
        prompt: body.prompt,
        text: body.text,
        characterId: body.characterId,
        consentConfirmed: body.consentConfirmed === true,
        projectId: body.projectId,
        voiceId: body.voiceId,
      });
      return NextResponse.json(result, { status: result.ok === false ? 409 : 200 });
    } catch (error) {
      const code = error instanceof Error ? error.message : "CAPABILITY_FAILED";
      return NextResponse.json({ ok: false, code, paidStarted: false, providerCalls: 0, hcConsumed: 0 }, { status: 409 });
    }
  }
  const message = body?.message?.trim() ?? "";
  if (!message) return NextResponse.json({ ok: false, code: "MESSAGE_REQUIRED" }, { status: 400 });
  const plan = planUniversalDirectorTurn({
    message,
    present: await presentForDirectorPlan(user.id, message, body?.present),
    confirmed: body?.confirmed === true,
  });
  return NextResponse.json({
    ok: true,
    plan,
    paidStarted: false,
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
  });
}
