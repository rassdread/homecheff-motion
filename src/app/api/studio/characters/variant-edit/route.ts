import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { executeTargetedCharacterVariantEdit } from "@/server/studio/studio-character-variant-edit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = await request.json().catch(() => null) as { message?: unknown; confirmed?: unknown } | null;
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!message) {
    return NextResponse.json({ ok: false, code: "MESSAGE_REQUIRED", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 }, { status: 400 });
  }
  const result = await executeTargetedCharacterVariantEdit({
    viewer: user,
    message,
    confirmed: body?.confirmed === true,
  });
  if (!result.ok) {
    return NextResponse.json(result, { status: result.code === "CHARACTER_NOT_FOUND" ? 404 : 409 });
  }
  return NextResponse.json(result);
}
