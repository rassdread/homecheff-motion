import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { executeAffiliateReviewPlates } from "@/server/studio/studio-affiliate-review-plates";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = await request.json().catch(() => null) as { message?: unknown; confirmed?: unknown } | null;
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!message) {
    return NextResponse.json({ ok: false, code: "MESSAGE_REQUIRED", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 }, { status: 400 });
  }
  try {
    const result = await executeAffiliateReviewPlates({
      viewer: user,
      message,
      confirmed: body?.confirmed === true,
    });
    if (!result.ok) {
      return NextResponse.json(result, { status: 409 });
    }
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({
      ok: false,
      code: "PLATE_GENERATION_FAILED",
      paidGenerationStarted: false,
      providerCalls: 0,
      hcConsumed: 0,
    }, { status: 409 });
  }
}
