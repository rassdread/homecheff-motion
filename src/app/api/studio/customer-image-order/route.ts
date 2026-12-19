import { NextResponse } from "next/server";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { LOCAL_TEST_CUSTOMER_EMAIL } from "@/server/auth/local-test-customer";
import { requireActiveUser } from "@/server/auth/permissions";
import { describeCustomerLookOrder, readLivePlate, runCustomerLookOrder } from "@/server/studio/customer-image-order";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { readScenePlate, runScenePlate } from "@/server/studio/customer-scene-plates";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  if (user.role === "admin") return NextResponse.json({ ok: false, code: "CUSTOMER_REQUIRED" }, { status: 403 });
  const resultName = new URL(request.url).searchParams.get("result");
  if (resultName) {
    if (!localCreativeFixtureEnabled() || user.email !== LOCAL_TEST_CUSTOMER_EMAIL) {
      return NextResponse.json({ ok: false, code: "UNPRICED_PROVIDER_BLOCKED" }, { status: 403 });
    }
    const referenceFile = resultName === "cheff-original"
      ? path.join(process.cwd(), ".local-media/orders/references/cheff-original.png")
      : "";
    const cutoutId = /^cut-[a-f0-9]{16}$/.test(resultName) ? resultName.slice(4) : "";
    const cutoutFile = cutoutId
      ? path.join(process.cwd(), ".local-media/orders/products/onder-de-lampen/cutouts", `${cutoutId}.png`)
      : "";
    const sceneId = resultName.startsWith("scene-") ? resultName.slice("scene-".length) : "";
    const bytes = referenceFile && existsSync(referenceFile)
      ? readFileSync(referenceFile)
      : cutoutFile && existsSync(cutoutFile)
        ? readFileSync(cutoutFile)
      : sceneId
        ? readScenePlate(sceneId)
        : readLivePlate(resultName);
    if (!bytes) return NextResponse.json({ ok: false, code: "NOT_READY" }, { status: 404 });
    return new NextResponse(new Uint8Array(bytes), {
      headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" },
    });
  }
  const result = await describeCustomerLookOrder(user.id, user.email);
  return NextResponse.json(result.body, { status: result.status });
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  if (user.role === "admin") return NextResponse.json({ ok: false, code: "CUSTOMER_REQUIRED" }, { status: 403 });
  const body = (await request.json().catch(() => null)) as {
    confirmed?: boolean;
    simulate?: boolean;
    executeLive?: boolean;
    idempotencyKey?: string;
    sceneId?: string;
    projectId?: string;
    dynamic?: {
      message?: string;
      characterName?: string;
      style?: "stylized-3d-mascot" | "photoreal-person";
      projectId?: string;
      versionId?: string;
      referenceIds?: string[];
      ceilingUsd?: number;
    };
  } | null;
  if (body?.sceneId) {
    const scene = await runScenePlate(user.email, { confirmed: body.confirmed === true, projectId: body.projectId, sceneId: body.sceneId });
    return NextResponse.json(scene.body, { status: scene.status });
  }
  const result = await runCustomerLookOrder(user.id, user.email, body ?? {});
  return NextResponse.json(result.body, { status: result.status });
}
