import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { listLibraryConsistencyRecords } from "@/server/studio/library-consistency-manifest-blob";
import { customerFacingLibraryConsistencyRecord } from "@/lib/studio-customer-facing-media";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) {
    return user;
  }

  const url = new URL(request.url);
  const limit = Math.min(80, Math.max(1, Number(url.searchParams.get("limit") ?? 12)));

  const records = (await listLibraryConsistencyRecords(user.id, limit)).map(customerFacingLibraryConsistencyRecord);
  return NextResponse.json({ ok: true, records });
}
