import { stat } from "node:fs/promises";
import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { certificationLocalPersistAllowed, readLiveLocalMedia, resolveLiveLocalMediaFile } from "@/server/studio/live-local-media";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ ownerId: string; assetId: string }> };

export async function GET(request: Request, context: Ctx) {
  if (!certificationLocalPersistAllowed()) return NextResponse.json({ ok: false }, { status: 404 });
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const { ownerId, assetId } = await context.params;
  if (user.id !== ownerId) return NextResponse.json({ ok: false }, { status: 404 });
  const filePath = resolveLiveLocalMediaFile(ownerId, assetId);
  if (!filePath) return NextResponse.json({ ok: false }, { status: 404 });
  const info = await stat(filePath).catch(() => null);
  if (!info?.isFile()) return NextResponse.json({ ok: false }, { status: 404 });
  const media = await readLiveLocalMedia(`/api/studio/live-local-media/${encodeURIComponent(ownerId)}/${assetId}`);
  const download = new URL(request.url).searchParams.get("download") === "1";
  return new NextResponse(new Uint8Array(media.bytes), {
    headers: {
      "Content-Type": media.contentType,
      "Cache-Control": "private, no-store",
      "Content-Length": String(info.size),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${assetId}"`,
    },
  });
}

export async function HEAD(request: Request, context: Ctx) {
  const response = await GET(request, context);
  return new NextResponse(null, { status: response.status, headers: response.headers });
}
