import { createHash, randomUUID } from "node:crypto";
import { list } from "@vercel/blob";
import { fetchStudioBlob, getBlobReadWriteToken, getPrivateBlobReadWriteToken, resolvePublicBlobUrlByPathname } from "@/lib/vercel-blob-config";
import { persistQuotaCheckedBlob } from "@/server/studio-account/studio-storage-enforcement";
import type {
  UserLibraryUploadAssetType,
  UserLibraryUploadManifest,
  UserLibraryUploadRecord,
} from "@/types/studio-user-upload-library";

const MAX_UPLOADS = 200;
const ownerQueues = new Map<string, Promise<unknown>>();

function manifestPathname(ownerId: string): string {
  return `studio/${ownerId}/user-uploads/manifest.json`;
}

function recordPathname(ownerId: string, storageKey: string): string {
  const hash = createHash("sha256").update(storageKey).digest("hex").slice(0, 32);
  return `studio/${ownerId}/user-uploads/records/${hash}.json`;
}

/**
 * Union by storage key. Incoming rows win on conflict and stay ahead of older rows.
 * Two writers that each read the same base and append a different file both survive.
 */
export function mergeUserLibraryUploads(
  current: UserLibraryUploadRecord[],
  incoming: UserLibraryUploadRecord[],
  limit = MAX_UPLOADS
): UserLibraryUploadRecord[] {
  const byKey = new Map<string, UserLibraryUploadRecord>();
  for (const record of [...incoming, ...current]) {
    const key = record.storageKey?.trim();
    if (!key || byKey.has(key)) continue;
    byKey.set(key, record);
  }
  return [...byKey.values()].slice(0, limit);
}

function enqueueOwner<T>(ownerId: string, task: () => Promise<T>): Promise<T> {
  const previous = ownerQueues.get(ownerId) ?? Promise.resolve();
  const run = previous.then(task, task);
  ownerQueues.set(
    ownerId,
    run.then(
      () => undefined,
      () => undefined
    )
  );
  return run;
}

async function readManifestDocument(ownerId: string): Promise<UserLibraryUploadManifest> {
  const pathname = manifestPathname(ownerId);
  const url = await resolvePublicBlobUrlByPathname(pathname);
  if (!url) {
    return { version: 1, ownerId, updatedAt: new Date().toISOString(), uploads: [] };
  }
  try {
    const res = await fetchStudioBlob(url);
    if (!res.ok) {
      return { version: 1, ownerId, updatedAt: new Date().toISOString(), uploads: [] };
    }
    const raw = (await res.json()) as UserLibraryUploadManifest;
    if (raw?.version !== 1 || !Array.isArray(raw.uploads)) {
      return { version: 1, ownerId, updatedAt: new Date().toISOString(), uploads: [] };
    }
    return {
      version: 1,
      ownerId,
      updatedAt: raw.updatedAt ?? new Date().toISOString(),
      uploads: raw.uploads.filter((u) => u && typeof u.id === "string"),
    };
  } catch {
    return { version: 1, ownerId, updatedAt: new Date().toISOString(), uploads: [] };
  }
}

async function listDurableUploadRecordsForToken(
  ownerId: string,
  token: string,
  prefix: string
): Promise<UserLibraryUploadRecord[]> {
  const found: UserLibraryUploadRecord[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ token, prefix, cursor, limit: MAX_UPLOADS });
    for (const blob of page.blobs) {
      const res = await fetchStudioBlob(blob.url);
      if (!res.ok) continue;
      const record = (await res.json()) as UserLibraryUploadRecord;
      if (record?.ownerId === ownerId && record.storageKey?.trim() && record.id) {
        found.push(record);
      }
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return found;
}

async function listDurableUploadRecords(ownerId: string): Promise<UserLibraryUploadRecord[]> {
  const prefix = `studio/${ownerId}/user-uploads/records/`;
  const found: UserLibraryUploadRecord[] = [];
  for (const token of [getPrivateBlobReadWriteToken(), getBlobReadWriteToken()]) {
    if (!token) continue;
    try {
      found.push(...(await listDurableUploadRecordsForToken(ownerId, token, prefix)));
    } catch {
      // Keep historical public records readable if one store listing fails.
    }
  }
  return found;
}

export async function readUserUploadLibraryManifest(
  ownerId: string
): Promise<UserLibraryUploadManifest> {
  const manifest = await readManifestDocument(ownerId);
  const durable = await listDurableUploadRecords(ownerId);
  return {
    ...manifest,
    uploads: mergeUserLibraryUploads(manifest.uploads, durable),
  };
}

export async function writeUserUploadLibraryManifest(manifest: UserLibraryUploadManifest): Promise<void> {
  const pathname = manifestPathname(manifest.ownerId);
  await persistQuotaCheckedBlob(manifest.ownerId, {
    pathname,
    body: Buffer.from(JSON.stringify({ ...manifest, updatedAt: new Date().toISOString() }), "utf8"),
    contentType: "application/json",
    allowOverwrite: true,
    context: {
      uploadTarget: pathname,
      provider: "studio_user_upload_manifest",
    },
  });
}

export async function registerUserLibraryUpload(params: {
  ownerId: string;
  assetType: UserLibraryUploadAssetType;
  mimeType: string;
  fileName: string;
  storageKey: string;
  sizeBytes?: number;
  publicUrl: string;
  thumbnailUrl?: string | null;
  originContext?: string;
}): Promise<UserLibraryUploadRecord> {
  return enqueueOwner(params.ownerId, async () => {
    const current = await readUserUploadLibraryManifest(params.ownerId);
    const existing = current.uploads.find((upload) => upload.storageKey === params.storageKey);
    if (existing) return existing;

    const record: UserLibraryUploadRecord = {
      id: randomUUID(),
      ownerId: params.ownerId,
      assetType: params.assetType,
      sourceType: "uploaded",
      mimeType: params.mimeType,
      fileName: params.fileName,
      storageKey: params.storageKey,
      sizeBytes: params.sizeBytes,
      publicUrl: params.publicUrl,
      thumbnailUrl: params.thumbnailUrl ?? null,
      createdAt: new Date().toISOString(),
      originContext: params.originContext,
      usedIn: [],
    };

    await persistQuotaCheckedBlob(params.ownerId, {
      pathname: recordPathname(params.ownerId, params.storageKey),
      body: Buffer.from(JSON.stringify(record), "utf8"),
      contentType: "application/json",
      allowOverwrite: true,
      context: {
        uploadTarget: recordPathname(params.ownerId, params.storageKey),
        provider: "studio_user_upload_record",
      },
    });

    const latest = await readManifestDocument(params.ownerId);
    const durable = await listDurableUploadRecords(params.ownerId);
    await writeUserUploadLibraryManifest({
      ...latest,
      uploads: mergeUserLibraryUploads(latest.uploads, [record, ...durable]),
    });
    return record;
  });
}

export async function listUserLibraryUploads(ownerId: string): Promise<UserLibraryUploadRecord[]> {
  const manifest = await readUserUploadLibraryManifest(ownerId);
  return manifest.uploads;
}
