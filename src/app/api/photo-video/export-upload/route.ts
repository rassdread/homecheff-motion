import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { requireActiveUser } from "@/server/auth/permissions";
import { PHOTO_VIDEO_EXPORT_BLOB_TTL_SEC, PHOTO_VIDEO_EXPORT_MAX_BYTES } from "@/lib/photo-video/export-handoff";
import { releaseUserStorage, reserveUserStorage } from "@/server/studio-account/studio-storage-enforcement";
import { getPrivateBlobReadWriteToken } from "@/lib/vercel-blob-config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const isTokenRequest =
    typeof body === "object" &&
    body != null &&
    "type" in body &&
    body.type === "blob.generate-client-token";
  let reservationId = "";
  if (isTokenRequest) {
    const hold = await reserveUserStorage(
      user.id,
      PHOTO_VIDEO_EXPORT_MAX_BYTES,
      PHOTO_VIDEO_EXPORT_BLOB_TTL_SEC * 1000
    );
    if (!hold.ok) return hold.response;
    reservationId = hold.reservationId;
  }

  try {
    const privateToken = getPrivateBlobReadWriteToken();
    if (!privateToken) {
      if (reservationId) await releaseUserStorage(user.id, reservationId).catch(() => undefined);
      return NextResponse.json({ error: "Upload failed" }, { status: 503 });
    }
    const json = await handleUpload({
      body,
      request,
      token: privateToken,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith("px4a-export/")) {
          throw new Error("Invalid pathname");
        }
        return {
          allowedContentTypes: ["video/mp4", "video/quicktime"],
          maximumSizeInBytes: PHOTO_VIDEO_EXPORT_MAX_BYTES,
          addRandomSuffix: true,
          validUntil: Date.now() + PHOTO_VIDEO_EXPORT_BLOB_TTL_SEC * 1000,
          cacheControlMaxAge: PHOTO_VIDEO_EXPORT_BLOB_TTL_SEC,
          tokenPayload: JSON.stringify({ userId: user.id, kind: "px4a-export", reservationId }),
        };
      },
      onUploadCompleted: async ({ tokenPayload }) => {
        const parsed = tokenPayload ? (JSON.parse(tokenPayload) as { reservationId?: string }) : {};
        if (parsed.reservationId) await releaseUserStorage(user.id, parsed.reservationId);
      },
    });
    return NextResponse.json(json);
  } catch {
    if (reservationId) await releaseUserStorage(user.id, reservationId).catch(() => undefined);
    return NextResponse.json({ error: "Upload failed" }, { status: 400 });
  }
}
