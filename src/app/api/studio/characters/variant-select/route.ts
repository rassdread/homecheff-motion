import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { loadDirectorMemory } from "@/server/studio/director-memory";
import { planCharacterVariantTurn } from "@/lib/studio-character-identity-variants";

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = await request.json().catch(() => null) as { message?: unknown; variantId?: unknown } | null;
  const variantId = typeof body?.variantId === "string" ? body.variantId.trim() : "";
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!variantId && !message) {
    return NextResponse.json({ ok: false, code: "VARIANT_REQUIRED" }, { status: 400 });
  }
  const memory = await loadDirectorMemory(user.id);
  const owned = memory.identities.flatMap((group) => group.variants).find((variant) => variant.id === variantId);
  if (variantId && !owned) {
    return NextResponse.json({ ok: false, code: "VARIANT_NOT_FOUND" }, { status: 404 });
  }
  const turn = planCharacterVariantTurn({
    message: message || `Ik kies ${owned?.name ?? variantId} als basis.`,
    characters: memory.characters,
  });
  return NextResponse.json({
    ok: true,
    selected: owned ?? turn.selected,
    turn,
    defaultUnchanged: true,
    paidGenerationStarted: false,
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
  });
}
