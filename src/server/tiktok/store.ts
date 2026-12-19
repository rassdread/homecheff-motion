import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret, userEncryptionKey } from "@/lib/tiktok/crypto";
import { readTikTokConfig, type TikTokEnvironment } from "@/lib/tiktok/config";
import type { TikTokTokenSet } from "@/lib/tiktok/api";
import type { TikTokMusicChoice } from "@/lib/tiktok/export-policy";

export type StoredTikTokConnection = {
  userId: string;
  environment: TikTokEnvironment;
  openId: string;
  scope: string;
  displayName: string | null;
  username: string | null;
  avatarUrl: string | null;
  tokens: TikTokTokenSet;
  connectedAt: string;
  updatedAt: string;
};

type ConnectionFile = {
  userId: string;
  environment: TikTokEnvironment;
  openId: string;
  scope: string;
  displayName: string | null;
  username: string | null;
  avatarUrl: string | null;
  encryptedTokens: string;
  connectedAt: string;
  updatedAt: string;
};

function rootDir(): string {
  return path.join(process.cwd(), ".local-media", "tiktok");
}

function connectionPath(userId: string, environment: TikTokEnvironment): string {
  return path.join(rootDir(), "connections", environment, `${userId}.json`);
}

function choicePath(userId: string, projectId: string): string {
  return path.join(rootDir(), "choices", userId, `${projectId}.json`);
}

function encryptTokens(userId: string, environment: TikTokEnvironment, tokens: TikTokTokenSet): string {
  const master = readTikTokConfig().encryptionKey;
  return encryptSecret(JSON.stringify(tokens), userEncryptionKey(master, userId, environment));
}

function decryptTokens(userId: string, environment: TikTokEnvironment, encryptedTokens: string): TikTokTokenSet {
  const master = readTikTokConfig().encryptionKey;
  try {
    return JSON.parse(decryptSecret(encryptedTokens, userEncryptionKey(master, userId, environment))) as TikTokTokenSet;
  } catch {
    // One-time compatibility for files encrypted with the previous shared key.
    return JSON.parse(decryptSecret(encryptedTokens, master)) as TikTokTokenSet;
  }
}

async function importLegacyConnection(userId: string, environment: TikTokEnvironment): Promise<StoredTikTokConnection | null> {
  try {
    const raw = await readFile(connectionPath(userId, environment), "utf8");
    const file = JSON.parse(raw) as ConnectionFile;
    if (file.userId !== userId || file.environment !== environment) return null;
    const tokens = decryptTokens(userId, environment, file.encryptedTokens);
    const connection: StoredTikTokConnection = { ...file, tokens };
    await saveTikTokConnection(connection);
    await unlink(connectionPath(userId, environment)).catch(() => undefined);
    return connection;
  } catch {
    return null;
  }
}

async function importLegacyChoice(userId: string, projectId: string): Promise<TikTokMusicChoice | null> {
  try {
    const choice = JSON.parse(await readFile(choicePath(userId, projectId), "utf8")) as TikTokMusicChoice;
    await saveTikTokMusicChoice(userId, projectId, choice);
    await unlink(choicePath(userId, projectId)).catch(() => undefined);
    return choice;
  } catch {
    return null;
  }
}

export async function saveTikTokConnection(connection: StoredTikTokConnection): Promise<void> {
  const encryptedTokens = encryptTokens(connection.userId, connection.environment, connection.tokens);
  await prisma.tikTokConnection.upsert({
    where: { userId_environment: { userId: connection.userId, environment: connection.environment } },
    create: {
      userId: connection.userId,
      environment: connection.environment,
      openId: connection.openId,
      scope: connection.scope,
      displayName: connection.displayName,
      username: connection.username,
      avatarUrl: connection.avatarUrl,
      encryptedTokens,
      connectedAt: new Date(connection.connectedAt),
    },
    update: {
      openId: connection.openId,
      scope: connection.scope,
      displayName: connection.displayName,
      username: connection.username,
      avatarUrl: connection.avatarUrl,
      encryptedTokens,
    },
  });
}

export async function readTikTokConnection(userId: string, environment = readTikTokConfig().environment): Promise<StoredTikTokConnection | null> {
  const row = await prisma.tikTokConnection.findUnique({
    where: { userId_environment: { userId, environment } },
  });
  if (!row || row.userId !== userId || row.environment !== environment) {
    return importLegacyConnection(userId, environment);
  }
  try {
    const tokens = decryptTokens(userId, environment, row.encryptedTokens);
    return {
      userId: row.userId,
      environment: row.environment as TikTokEnvironment,
      openId: row.openId,
      scope: row.scope,
      displayName: row.displayName,
      username: row.username,
      avatarUrl: row.avatarUrl,
      tokens,
      connectedAt: row.connectedAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  } catch {
    return null;
  }
}

export async function deleteTikTokConnection(userId: string, environment = readTikTokConfig().environment): Promise<void> {
  await prisma.tikTokConnection.deleteMany({ where: { userId, environment } });
  await prisma.tikTokMediaGrant.deleteMany({ where: { userId, environment } });
  await unlink(connectionPath(userId, environment)).catch(() => undefined);
}

export async function saveTikTokMusicChoice(userId: string, projectId: string, choice: TikTokMusicChoice | null): Promise<void> {
  const environment = readTikTokConfig().environment;
  if (!choice) {
    await prisma.tikTokMusicChoice.deleteMany({ where: { userId, environment, projectId } });
    await unlink(choicePath(userId, projectId)).catch(() => undefined);
    return;
  }
  await prisma.tikTokMusicChoice.upsert({
    where: { userId_environment_projectId: { userId, environment, projectId } },
    create: { userId, environment, projectId, payload: choice },
    update: { payload: choice },
  });
}

export async function readTikTokMusicChoice(userId: string, projectId: string): Promise<TikTokMusicChoice | null> {
  const environment = readTikTokConfig().environment;
  const row = await prisma.tikTokMusicChoice.findUnique({
    where: { userId_environment_projectId: { userId, environment, projectId } },
  });
  if (!row || row.userId !== userId) return importLegacyChoice(userId, projectId);
  return row.payload as TikTokMusicChoice;
}

export type StoredPublishJob = {
  userId: string;
  mode: "draft" | "direct";
  publishId: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  idempotencyKey: string;
};

export async function savePublishJob(job: StoredPublishJob): Promise<void> {
  const environment = readTikTokConfig().environment;
  await prisma.tikTokPublishJob.upsert({
    where: { userId_environment_idempotencyKey: { userId: job.userId, environment, idempotencyKey: job.idempotencyKey } },
    create: {
      userId: job.userId,
      environment,
      idempotencyKey: job.idempotencyKey,
      mode: job.mode,
      publishId: job.publishId,
      status: job.status,
    },
    update: {
      mode: job.mode,
      publishId: job.publishId,
      status: job.status,
    },
  });
}

export async function readPublishJob(userId: string, idempotencyKey: string): Promise<StoredPublishJob | null> {
  const environment = readTikTokConfig().environment;
  const row = await prisma.tikTokPublishJob.findUnique({
    where: { userId_environment_idempotencyKey: { userId, environment, idempotencyKey } },
  });
  if (!row || row.userId !== userId) return null;
  return {
    userId: row.userId,
    mode: row.mode === "direct" ? "direct" : "draft",
    publishId: row.publishId,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    idempotencyKey: row.idempotencyKey,
  };
}

function favoritesPath(userId: string, environment: TikTokEnvironment): string {
  return path.join(rootDir(), "favorites", environment, `${userId}.json`);
}

export type TikTokFavoriteRecord = {
  commercialMusicId: string;
  title: string;
  artist: string;
  duration: number | null;
  thumbnailUrl: string | null;
  previewUrl: string | null;
  genres: string[];
  rankPosition: number;
  rankChange: number | null;
  rankChangeDays: number | null;
  isNewEntry: boolean;
  trendingHistory: Array<{ date: string; rank: number | null }>;
  fullDurationSongClip: { songClipId: string; previewUrl: string | null; duration: number | null } | null;
  trendingSongClip: { songClipId: string; previewUrl: string | null; duration: number | null } | null;
};

function favoriteIdOf(item: unknown): string | null {
  if (typeof item === "string" && item.length > 0) return item;
  if (item && typeof item === "object" && typeof (item as { commercialMusicId?: unknown }).commercialMusicId === "string") {
    const id = (item as { commercialMusicId: string }).commercialMusicId;
    return id.length > 0 ? id : null;
  }
  return null;
}

function favoriteIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(favoriteIdOf).filter((item): item is string => Boolean(item)))];
}

function favoriteRecord(item: unknown): TikTokFavoriteRecord | null {
  if (!item || typeof item !== "object") return null;
  const row = item as Partial<TikTokFavoriteRecord>;
  if (typeof row.commercialMusicId !== "string" || !row.commercialMusicId) return null;
  return {
    commercialMusicId: row.commercialMusicId,
    title: typeof row.title === "string" ? row.title : "Onbekend nummer",
    artist: typeof row.artist === "string" ? row.artist : "Onbekende artiest",
    duration: typeof row.duration === "number" ? row.duration : null,
    thumbnailUrl: typeof row.thumbnailUrl === "string" ? row.thumbnailUrl : null,
    previewUrl: typeof row.previewUrl === "string" ? row.previewUrl : null,
    genres: Array.isArray(row.genres) ? row.genres.filter((genre): genre is string => typeof genre === "string") : [],
    rankPosition: typeof row.rankPosition === "number" ? row.rankPosition : 0,
    rankChange: typeof row.rankChange === "number" ? row.rankChange : null,
    rankChangeDays: typeof row.rankChangeDays === "number" ? row.rankChangeDays : null,
    isNewEntry: row.isNewEntry === true,
    trendingHistory: Array.isArray(row.trendingHistory) ? row.trendingHistory : [],
    fullDurationSongClip: row.fullDurationSongClip ?? null,
    trendingSongClip: row.trendingSongClip ?? null,
  };
}

function favoriteRecords(value: unknown): TikTokFavoriteRecord[] {
  if (!Array.isArray(value)) return [];
  return value.map(favoriteRecord).filter((item): item is TikTokFavoriteRecord => Boolean(item));
}

async function importLegacyFavorites(userId: string, environment: TikTokEnvironment): Promise<string[]> {
  try {
    const parsed = JSON.parse(await readFile(favoritesPath(userId, environment), "utf8")) as unknown;
    const ids = favoriteIds(parsed);
    if (ids.length > 0) await saveTikTokFavorites(userId, ids, environment);
    await unlink(favoritesPath(userId, environment)).catch(() => undefined);
    return ids;
  } catch {
    return [];
  }
}

export async function readTikTokFavorites(userId: string, environment = readTikTokConfig().environment): Promise<string[]> {
  const stored = await readTikTokFavoriteStore(userId, environment);
  return stored.ids;
}

export async function readTikTokFavoriteStore(userId: string, environment = readTikTokConfig().environment): Promise<{ ids: string[]; tracks: TikTokFavoriteRecord[] }> {
  try {
    const row = await prisma.tikTokMusicFavorite.findUnique({
      where: { userId_environment: { userId, environment } },
    });
    if (row && row.userId === userId && row.environment === environment) {
      return { ids: favoriteIds(row.ids), tracks: favoriteRecords(row.ids) };
    }
  } catch {
    // Table may be absent until the additive migration is applied.
  }
  const ids = await importLegacyFavorites(userId, environment);
  return { ids, tracks: [] };
}

export async function saveTikTokFavorites(
  userId: string,
  ids: string[],
  environment = readTikTokConfig().environment,
  tracks: TikTokFavoriteRecord[] = [],
): Promise<string[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  const snapshots = tracks.filter((track) => unique.includes(track.commercialMusicId));
  const payload = unique.map((id) => snapshots.find((track) => track.commercialMusicId === id) ?? id);
  try {
    await prisma.tikTokMusicFavorite.upsert({
      where: { userId_environment: { userId, environment } },
      create: { userId, environment, ids: payload },
      update: { ids: payload },
    });
    await unlink(favoritesPath(userId, environment)).catch(() => undefined);
    return unique;
  } catch {
    await mkdir(path.dirname(favoritesPath(userId, environment)), { recursive: true });
    await writeFile(favoritesPath(userId, environment), JSON.stringify(payload), "utf8");
    return unique;
  }
}

export async function ensureTikTokStoreDir(): Promise<void> {
  await mkdir(rootDir(), { recursive: true });
}
