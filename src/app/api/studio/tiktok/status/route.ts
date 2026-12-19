import { NextResponse } from "next/server";
import { requireTikTokInternalUser } from "@/server/tiktok/access";
import { fetchPublishStatus } from "@/lib/tiktok/api";
import { getFreshTikTokConnection } from "@/server/tiktok/session";
import { readPublishJob, savePublishJob } from "@/server/tiktok/store";

export async function POST(request: Request) {
  const user = await requireTikTokInternalUser();
  if (user instanceof NextResponse) return user;
  const body = (await request.json().catch(() => null)) as { publishId?: string; idempotencyKey?: string } | null;
  const connection = await getFreshTikTokConnection(user.id);
  if (!connection) return NextResponse.json({ ok: false, errorCode: "tiktok_not_connected" }, { status: 409 });
  const job = body?.idempotencyKey ? await readPublishJob(user.id, body.idempotencyKey) : null;
  const publishId = body?.publishId || job?.publishId;
  if (!publishId) return NextResponse.json({ ok: false, errorCode: "publish_id_required" }, { status: 400 });
  if (job && job.userId !== user.id) return NextResponse.json({ ok: false, errorCode: "forbidden" }, { status: 403 });
  const status = await fetchPublishStatus(connection.tokens.accessToken, publishId);
  if (job) {
    await savePublishJob({ ...job, status: status.status || job.status, updatedAt: new Date().toISOString() });
  }
  return NextResponse.json(status, { status: status.ok ? 200 : status.httpStatus || 502 });
}
