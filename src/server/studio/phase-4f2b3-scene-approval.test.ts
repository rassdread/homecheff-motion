import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/server/auth/session";
import { setLocalGrowthBalance } from "@/lib/local-creative-growth-ledger";
import {
  confirmCreativeCustomerProduction,
  decidePreparedScene,
  holdSceneForApproval,
  resumeCreativeCustomerProduction,
} from "@/server/studio/creative-customer-production";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const CENTRAL = "local-phase4f2b3-customer";

async function balance(centralUserId: string): Promise<number | null> {
  const rows = await prisma.$queryRawUnsafe<Array<{ available_hc: number }>>(
    "SELECT available_hc FROM local_growth_balance WHERE central_user_id = $1",
    centralUserId,
  );
  return rows[0]?.available_hc ?? null;
}

describe("scene approval holds motion", () => {
  it("captures preparation, blocks motion after rejection, and leaves the other local balance alone", async () => {
    assert.equal(process.env.HC_LOCAL_CREATIVE_FIXTURE, "1");
    assert.match(process.env.DATABASE_URL ?? "", /homecheff_phase4d1/);
    const untouched = await balance("local-phase4d1-customer");
    await setLocalGrowthBalance(CENTRAL, 300);
    const user = await prisma.user.upsert({
      where: { email: "phase4f2b3-customer@localhost.test" },
      update: {},
      create: {
        email: "phase4f2b3-customer@localhost.test",
        role: "user",
        isActive: true,
        centralUserId: CENTRAL,
        passwordHash: hashPassword("local-only"),
      },
    });
    const prepared = await confirmCreativeCustomerProduction({
      userId: user.id,
      centralUserId: CENTRAL,
      presetId: "red_carpet_moment",
      imageBytes: PNG,
      idempotencyKey: "phase4f2b3-scene",
      pauseAfter: "image",
      approvalFingerprint: "red_carpet_moment|",
    });
    assert.equal(prepared.state.steps.motion, undefined);
    await holdSceneForApproval({
      userId: user.id,
      projectId: prepared.projectId,
      fingerprint: "red_carpet_moment|",
      trace: [{ role: "primary_portrait", destination: "image_preparation" }],
    });
    await assert.rejects(
      () => resumeCreativeCustomerProduction({ userId: user.id, centralUserId: CENTRAL, projectId: prepared.projectId }),
      /APPROVAL_REQUIRED/,
    );
    await decidePreparedScene({
      userId: user.id,
      projectId: prepared.projectId,
      decision: "rejected",
      fingerprint: "red_carpet_moment|",
    });
    await assert.rejects(
      () => resumeCreativeCustomerProduction({ userId: user.id, centralUserId: CENTRAL, projectId: prepared.projectId }),
      /SCENE_REJECTED/,
    );
    assert.equal(await balance(CENTRAL), 288);
    assert.equal(await balance("local-phase4d1-customer"), untouched);
    const stranger = await prisma.animationProject.findFirst({
      where: { id: prepared.projectId, ownerId: "someone-else" },
    });
    assert.equal(stranger, null);
  });
});
