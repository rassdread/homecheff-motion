import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { DEVELOPMENT_ACCEPT_LABEL, DEVELOPMENT_PROJECT_ID, developmentExceptionAllowed, layerDecompositionQuote } from "@/lib/studio-2-layer-quote";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { LOCAL_TEST_CUSTOMER_EMAIL, localTestCustomerAllowed } from "@/server/auth/local-test-customer";
import { requireActiveUser } from "@/server/auth/permissions";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";
import { confirmDevelopmentLayerTrial, confirmLayerTrial, developmentLayerDir } from "@/server/studio/gemini-layer-decomposition";

export const runtime = "nodejs";
export const maxDuration = 300;

const FILES = new Set([
  "record.json",
  "review.json",
  "reconstruction.png",
  "without-plants.png",
  "layer-0.png",
  "layer-1.png",
  "layer-2.png",
  "layer-3.png",
  "layer-4.png",
  "layer-5.png",
]);

function localDatabase(): boolean {
  try {
    assertLocalTestDatabase();
    return true;
  } catch {
    return false;
  }
}

function gate(request: Request, email: string) {
  return {
    localFixture: localCreativeFixtureEnabled(),
    localDatabase: localDatabase(),
    localHost: localTestCustomerAllowed({
      host: request.headers.get("host"),
      forwardedHost: request.headers.get("x-forwarded-host"),
    }),
    ownerEmail: email,
    projectId: DEVELOPMENT_PROJECT_ID,
    label: DEVELOPMENT_ACCEPT_LABEL,
  };
}

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const file = new URL(request.url).searchParams.get("file");
  const allowed = developmentExceptionAllowed(gate(request, user.email));
  if (!file) {
    let record: unknown = null;
    let review: unknown = null;
    if (allowed) {
      try { record = JSON.parse(await readFile(path.join(developmentLayerDir(), "record.json"), "utf8")); } catch { record = null; }
      try { review = JSON.parse(await readFile(path.join(developmentLayerDir(), "review.json"), "utf8")); } catch { review = null; }
    }
    return NextResponse.json({ quote: layerDecompositionQuote(), exceptionAvailable: allowed, record, review });
  }
  if (!allowed || !FILES.has(file)) return NextResponse.json({ ok: false }, { status: 404 });
  try {
    const bytes = await readFile(path.join(developmentLayerDir(), file));
    const type = file.endsWith(".png") ? "image/png" : "application/json";
    return new NextResponse(bytes, { headers: { "Content-Type": type, "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, code: "NOT_READY" }, { status: 404 });
  }
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = await request.json().catch(() => null) as { confirmedLabel?: string; projectId?: string } | null;
  const label = body?.confirmedLabel ?? "";
  const projectId = body?.projectId ?? "";
  if (label === DEVELOPMENT_ACCEPT_LABEL) {
    const current = gate(request, user.email);
    const result = await confirmDevelopmentLayerTrial({
      confirmedLabel: label,
      projectId,
      ownerEmail: user.email,
      ownerId: user.id,
      localFixture: current.localFixture,
      localDatabase: current.localDatabase,
      localHost: current.localHost,
    });
    return NextResponse.json(result.body, { status: result.status });
  }
  const result = await confirmLayerTrial({ confirmedLabel: label, projectId });
  return NextResponse.json(result.body, { status: result.status });
}
