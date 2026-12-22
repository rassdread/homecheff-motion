import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireActiveUser } from "@/server/auth/permissions";
import { isPrivateBlobConfigured, uploadCustomerMediaBlob } from "@/lib/vercel-blob-config";
import { buildPersistedAsset } from "@/lib/studio-orchestrator-asset-persist";
import { commitUserStorage, releaseUserStorage, reserveUserStorage } from "@/server/studio-account/studio-storage-enforcement";
import type { HcPersistedProductionAssetKind } from "@/types/studio-video-production";

const VALID_KINDS = new Set<HcPersistedProductionAssetKind>([
  "photo",
  "photos",
  "music",
  "voice",
  "video",
  "logo",
  "product_image",
]);

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) {
    return user;
  }

  if (!isPrivateBlobConfigured()) {
    return NextResponse.json({ error: "Storage not configured" }, { status: 503 });
  }

  const form = await request.formData();
  const file = form.get("file");
  const kindRaw = form.get("kind")?.toString() ?? "photo";
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file" }, { status: 400 });
  }
  if (!VALID_KINDS.has(kindRaw as HcPersistedProductionAssetKind)) {
    return NextResponse.json({ error: "Invalid asset kind" }, { status: 400 });
  }
  const kind = kindRaw as HcPersistedProductionAssetKind;

  const storageHold = await reserveUserStorage(user.id, file.size);
  if (!storageHold.ok) return storageHold.response;

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
  const path = `production/${user.id}/${randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  let blob;
  try {
    blob = await uploadCustomerMediaBlob({
      pathname: path,
      body: buffer,
      contentType: file.type || "application/octet-stream",
      context: { uploadTarget: path, provider: "studio-orchestrator-upload" },
    });
  } catch (error) {
    await releaseUserStorage(user.id, storageHold.reservationId);
    throw error;
  }
  await commitUserStorage({
    userId: user.id,
    reservationId: storageHold.reservationId,
    actualBytes: buffer.length,
    storageKey: path,
  });

  const asset = buildPersistedAsset({
    kind,
    url: blob.url,
    storageKey: path,
    fileName: file.name,
    mimeType: file.type,
    durationSeconds: kind === "music" ? undefined : undefined,
  });

  return NextResponse.json({ ok: true, asset });
}
