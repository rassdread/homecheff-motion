import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { applyBrandingUpgrade, brandingUpgradeCharge, readStoredBrandingChoice } from "@/lib/studio-2-branding-choice";
import { requireActiveUser } from "@/server/auth/permissions";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";

export async function POST(request: Request) {
  try {
    assertLocalTestDatabase();
  } catch {
    return NextResponse.json({ ok: false, code: "LOCAL_DATABASE_REQUIRED" }, { status: 409 });
  }
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = (await request.json().catch(() => null)) as { projectId?: string; version?: number; simulatePayment?: boolean } | null;
  if (!body?.projectId || !body.version) {
    return NextResponse.json({ ok: false, code: "PROJECT_REQUIRED" }, { status: 400 });
  }
  if (body.simulatePayment !== true) {
    return NextResponse.json({ ok: false, code: "SIMULATED_PAYMENT_REQUIRED", hcReserved: 0, hcConsumed: 0 }, { status: 409 });
  }
  const project = await prisma.animationProject.findFirst({
    where: { id: body.projectId, ownerId: user.id },
    include: { renderVersions: true },
  });
  const row = project?.renderVersions.find((item) => item.renderVersionNumber === body.version);
  if (!project || !row) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
  const choice = readStoredBrandingChoice(row.settingsSnapshot, project.id, row.id);
  const quote = brandingUpgradeCharge(choice);
  if (!quote.allowed) {
    return NextResponse.json({ ok: false, code: "UPGRADE_NOT_NEEDED", quote, hcReserved: 0, hcConsumed: 0 }, { status: 409 });
  }
  const next = applyBrandingUpgrade(choice);
  const snapshot = {
    ...(row.settingsSnapshot && typeof row.settingsSnapshot === "object" ? row.settingsSnapshot as Record<string, unknown> : {}),
    studioCredit: next.studioCredit,
    brandingUpgraded: next.brandingUpgraded,
    discountHcEnjoyed: next.discountHcEnjoyed,
  };
  const handoff = project.studioHandoffJson as { creativeProduction?: { versions?: Array<{ number: number; path: string; cleanPath?: string; creditPath?: string }> } } | null;
  const stored = handoff?.creativeProduction?.versions?.find((item) => item.number === body.version);
  const cleanUrl = `/api/studio/creative-production/media?projectId=${project.id}&version=${body.version}&clean=1`;
  await prisma.projectRenderVersion.update({
    where: { id: row.id },
    data: {
      settingsSnapshot: snapshot,
      cleanVideoUrl: cleanUrl,
      finalVideoUrl: stored?.cleanPath
        ? `/api/studio/creative-production/media?projectId=${project.id}&version=${body.version}`
        : row.finalVideoUrl,
    },
  });
  if (stored?.cleanPath && handoff?.creativeProduction?.versions) {
    stored.path = stored.cleanPath;
    await prisma.animationProject.update({
      where: { id: project.id },
      data: { studioHandoffJson: handoff },
    });
  }
  return NextResponse.json({
    ok: true,
    quote,
    choice: next,
    regenerate: false,
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
    simulatedPayment: true,
  });
}
