import { refreshUserAccessToken, type TikTokTokenSet } from "@/lib/tiktok/api";
import { readTikTokConfig } from "@/lib/tiktok/config";
import { readTikTokConnection, saveTikTokConnection, type StoredTikTokConnection } from "@/server/tiktok/store";

export async function getFreshTikTokConnection(userId: string): Promise<StoredTikTokConnection | null> {
  const connection = await readTikTokConnection(userId);
  if (!connection) return null;
  if (connection.tokens.expiresAt - Date.now() > 60_000) return connection;
  if (connection.tokens.refreshExpiresAt <= Date.now()) return connection;
  const refreshed = await refreshUserAccessToken(readTikTokConfig(), connection.tokens.refreshToken);
  if (!refreshed.ok || !refreshed.tokens) return connection;
  const next: StoredTikTokConnection = {
    ...connection,
    tokens: {
      ...refreshed.tokens,
      openId: refreshed.tokens.openId || connection.openId,
    } satisfies TikTokTokenSet,
    scope: refreshed.tokens.scope || connection.scope,
    updatedAt: new Date().toISOString(),
  };
  await saveTikTokConnection(next);
  return next;
}

export function publicConnectionView(connection: StoredTikTokConnection | null) {
  if (!connection) {
    return {
      connected: false,
      displayName: null,
      username: null,
      avatarUrl: null,
      scope: null,
      environment: readTikTokConfig().environment,
      expiresAt: null,
      needsReconnect: false,
    };
  }
  return {
    connected: true,
    displayName: connection.displayName,
    username: connection.username,
    avatarUrl: connection.avatarUrl,
    scope: connection.scope,
    environment: connection.environment,
    expiresAt: connection.tokens.expiresAt,
    needsReconnect: connection.tokens.refreshExpiresAt <= Date.now(),
  };
}
