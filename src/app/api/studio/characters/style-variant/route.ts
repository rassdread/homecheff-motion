import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { prepareInheritedStyleVariant } from "@/server/studio/studio-character-style-variant";
import type { CharacterStyleTarget } from "@/lib/studio-character-style-conversion";

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = await request.json().catch(() => null) as {
    characterId?: unknown;
    message?: unknown;
    toStyle?: unknown;
    confirmed?: unknown;
  } | null;
  const characterId = typeof body?.characterId === "string" ? body.characterId.trim() : "";
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!characterId || !message) {
    return NextResponse.json({ ok: false, code: "CHARACTER_AND_MESSAGE_REQUIRED" }, { status: 400 });
  }
  const toStyle = body?.toStyle === "photoreal-human" || body?.toStyle === "stylized-animation" || body?.toStyle === "stylized-3d" || body?.toStyle === "cartoon"
    ? body.toStyle as CharacterStyleTarget
    : null;
  const result = await prepareInheritedStyleVariant({
    viewer: user,
    characterId,
    message,
    toStyle,
    confirmed: body?.confirmed === true,
  });
  if (!result.ok) return NextResponse.json(result, { status: result.code === "CHARACTER_NOT_FOUND" ? 404 : 409 });
  return NextResponse.json(result);
}
