import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";
import { advanceLiveProduction, applyLiveSoundEdit, readLiveProduction } from "@/server/studio/customer-live-production";
import { parseEventSoundInstruction } from "@/lib/studio-event-sfx";
import { reviseCustomerSimulation, runCustomerSimulation } from "@/server/studio/customer-production-run";
import { isHomeCheffOwnerEmail } from "@/lib/studio-homecheff-brand-voice";
import { prisma } from "@/lib/prisma";

async function latestLiveVersion(ownerId: string, projectId: string): Promise<number> {
  const project = await prisma.animationProject.findFirst({
    where: { id: projectId, ownerId },
    select: { renderVersions: { select: { renderVersionNumber: true }, orderBy: { renderVersionNumber: "desc" }, take: 1 } },
  });
  return project?.renderVersions[0]?.renderVersionNumber ?? 1;
}

export const maxDuration = 300;

function failure(error: unknown): NextResponse {
  const code = error instanceof Error ? error.message : "PRODUCTION_FAILED";
  const status = code === "PROJECT_NOT_FOUND" ? 404 : 409;
  return NextResponse.json({ ok: false, code, providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status });
}

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const projectId = new URL(request.url).searchParams.get("projectId")?.trim() ?? "";
  if (!projectId) return NextResponse.json({ ok: false, code: "PROJECT_REQUIRED" }, { status: 400 });
  const live = await readLiveProduction(user.id, projectId);
  if (!live) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
  if (live.status === "generating") {
    const advanced = await advanceLiveProduction({
      userId: user.id,
      email: user.email,
      role: user.role,
      messages: live.messages?.length ? live.messages : [live.title],
      quoteHash: live.quoteHash,
      confirmed: true,
      projectId,
      title: live.title,
    });
    return NextResponse.json(advanced, { status: advanced.ok ? 200 : advanced.status });
  }
  return NextResponse.json({
    ok: live.status === "completed",
    projectId,
    status: live.status,
    videoUrl: live.status === "completed" ? `/api/studio/creative-production/media?projectId=${projectId}&version=${await latestLiveVersion(user.id, projectId)}` : null,
    live,
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
  });
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = (await request.json().catch(() => null)) as {
    stage?: string;
    messages?: unknown;
    instruction?: unknown;
    projectId?: unknown;
    quoteHash?: unknown;
    confirmed?: unknown;
    live?: unknown;
    title?: unknown;
  } | null;
  if (typeof body?.instruction === "string" && typeof body.projectId === "string" && parseEventSoundInstruction(body.instruction)) {
    const edited = await applyLiveSoundEdit({ userId: user.id, projectId: body.projectId, instruction: body.instruction });
    return NextResponse.json({ ...edited, providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status: edited.ok ? 200 : 409 });
  }
  if (body?.live === true) {
    const messages = Array.isArray(body.messages) ? body.messages.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
    const result = await advanceLiveProduction({
      userId: user.id,
      email: user.email,
      role: user.role,
      messages,
      quoteHash: typeof body.quoteHash === "string" ? body.quoteHash : "live",
      confirmed: body.confirmed === true,
      projectId: typeof body.projectId === "string" ? body.projectId : null,
      title: typeof body.title === "string" ? body.title : null,
    });
    return NextResponse.json(result, { status: result.ok ? 200 : result.status });
  }
  try {
    assertLocalTestDatabase();
  } catch {
    return NextResponse.json({ ok: false, code: "LOCAL_DATABASE_REQUIRED", providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status: 409 });
  }
  if (user.role === "admin" && !isHomeCheffOwnerEmail(user.email)) {
    return NextResponse.json({ ok: false, code: "CUSTOMER_ROLE_REQUIRED", providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status: 403 });
  }
  const quoteHash = typeof body?.quoteHash === "string" ? body.quoteHash : "";
  const confirmed = body?.confirmed === true;
  try {
    if (body?.stage === "revise") {
      const result = await reviseCustomerSimulation({
        userId: user.id,
        projectId: typeof body.projectId === "string" ? body.projectId : "",
        instruction: typeof body.instruction === "string" ? body.instruction : "",
        quoteHash,
        confirmed,
      });
      return NextResponse.json({ ok: true, ...result, providerCalls: 0, hcReserved: 0, hcConsumed: 0 });
    }
    const messages = Array.isArray(body?.messages) ? body.messages.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
    const result = await runCustomerSimulation({ userId: user.id, messages, quoteHash, confirmed });
    return NextResponse.json({ ok: true, ...result, providerCalls: 0, hcReserved: 0, hcConsumed: 0 });
  } catch (error) {
    return failure(error);
  }
}
