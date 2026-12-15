/**
 * Isolated stand-in for the Growth HTTP boundary.
 * Rows live only in the local test database. No network call.
 */

import { prisma } from "@/lib/prisma";

type Hold = {
  id: string;
  central_user_id: string;
  amount_hc: number;
  idempotency_key: string;
  captured: boolean;
  released: boolean;
};

function assertLocalDatabase(): void {
  const url = process.env.DATABASE_URL ?? "";
  if (!url.includes("127.0.0.1") && !url.includes("localhost")) {
    throw new Error("LOCAL_GROWTH_REQUIRES_LOCAL_DATABASE");
  }
}

async function ready(): Promise<void> {
  assertLocalDatabase();
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS local_growth_balance (
      central_user_id text PRIMARY KEY,
      available_hc integer NOT NULL
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS local_growth_hold (
      id text PRIMARY KEY,
      central_user_id text NOT NULL,
      amount_hc integer NOT NULL,
      idempotency_key text UNIQUE NOT NULL,
      captured boolean NOT NULL DEFAULT false,
      released boolean NOT NULL DEFAULT false
    )
  `);
}

export async function resetLocalGrowthLedger(): Promise<void> {
  await ready();
  await prisma.$executeRawUnsafe("DELETE FROM local_growth_hold");
  await prisma.$executeRawUnsafe("DELETE FROM local_growth_balance");
}

export async function setLocalGrowthBalance(centralUserId: string, availableHc: number): Promise<void> {
  await ready();
  await prisma.$executeRawUnsafe(
    `INSERT INTO local_growth_balance (central_user_id, available_hc) VALUES ($1, $2)
     ON CONFLICT (central_user_id) DO UPDATE SET available_hc = EXCLUDED.available_hc`,
    centralUserId,
    availableHc
  );
}

export async function localGrowthSnapshot(): Promise<{
  capturedHc: number;
  releasedHc: number;
  openReservedHc: number;
}> {
  await ready();
  const rows = await prisma.$queryRawUnsafe<Array<{ captured: boolean; released: boolean; amount_hc: number }>>(
    "SELECT captured, released, amount_hc FROM local_growth_hold"
  );
  let capturedHc = 0;
  let releasedHc = 0;
  let openReservedHc = 0;
  for (const hold of rows) {
    if (hold.captured) capturedHc += hold.amount_hc;
    else if (hold.released) releasedHc += hold.amount_hc;
    else openReservedHc += hold.amount_hc;
  }
  return { capturedHc, releasedHc, openReservedHc };
}

function bodyOf(init: RequestInit): Record<string, unknown> {
  if (typeof init.body !== "string") return {};
  return JSON.parse(init.body) as Record<string, unknown>;
}

export async function answerLocalGrowth(
  path: string,
  init: RequestInit & { centralUserId?: string }
): Promise<{ ok: boolean; status: number; json: unknown }> {
  await ready();
  const body = bodyOf(init);
  const centralUserId = String(body.centralUserId ?? init.centralUserId ?? "");
  if (path.endsWith("/wallet")) {
    const rows = await prisma.$queryRawUnsafe<Array<{ available_hc: number }>>(
      "SELECT available_hc FROM local_growth_balance WHERE central_user_id = $1",
      centralUserId
    );
    return { ok: true, status: 200, json: { availableHc: rows[0]?.available_hc ?? 0, reservedHc: 0 } };
  }
  if (path.includes("/quote")) return { ok: false, status: 404, json: null };
  if (path.endsWith("/reserve")) {
    const key = String(body.idempotencyKey ?? "");
    const existing = await prisma.$queryRawUnsafe<Hold[]>(
      "SELECT * FROM local_growth_hold WHERE idempotency_key = $1",
      key
    );
    if (existing[0]) {
      return { ok: true, status: 200, json: { reservationId: existing[0].id, billed: "CENTRAL_HC" } };
    }
    const amountHc = Math.floor(Number(body.overrideHc ?? 0));
    const balance = await prisma.$queryRawUnsafe<Array<{ available_hc: number }>>(
      "SELECT available_hc FROM local_growth_balance WHERE central_user_id = $1",
      centralUserId
    );
    const available = balance[0]?.available_hc ?? 0;
    if (amountHc > available) return { ok: false, status: 409, json: { code: "INSUFFICIENT_HC" } };
    const id = `local-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    await prisma.$executeRawUnsafe(
      "UPDATE local_growth_balance SET available_hc = available_hc - $2 WHERE central_user_id = $1",
      centralUserId,
      amountHc
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO local_growth_hold (id, central_user_id, amount_hc, idempotency_key) VALUES ($1, $2, $3, $4)`,
      id,
      centralUserId,
      amountHc,
      key
    );
    return { ok: true, status: 200, json: { reservationId: id, billed: "CENTRAL_HC" } };
  }
  if (path.endsWith("/capture")) {
    const updated = await prisma.$executeRawUnsafe(
      "UPDATE local_growth_hold SET captured = true WHERE id = $1 AND released = false",
      String(body.reservationId ?? "")
    );
    if (!updated) return { ok: false, status: 409, json: { code: "CAPTURE_FAILED" } };
    return { ok: true, status: 200, json: { ok: true } };
  }
  if (path.endsWith("/release")) {
    const rows = await prisma.$queryRawUnsafe<Hold[]>(
      "SELECT * FROM local_growth_hold WHERE id = $1 AND captured = false AND released = false",
      String(body.reservationId ?? "")
    );
    const hold = rows[0];
    if (!hold) return { ok: false, status: 409, json: { code: "RELEASE_FAILED" } };
    await prisma.$executeRawUnsafe("UPDATE local_growth_hold SET released = true WHERE id = $1", hold.id);
    await prisma.$executeRawUnsafe(
      "UPDATE local_growth_balance SET available_hc = available_hc + $2 WHERE central_user_id = $1",
      hold.central_user_id,
      hold.amount_hc
    );
    return { ok: true, status: 200, json: { ok: true, releasedHc: hold.amount_hc } };
  }
  return { ok: false, status: 404, json: { code: "LOCAL_GROWTH_UNKNOWN" } };
}
