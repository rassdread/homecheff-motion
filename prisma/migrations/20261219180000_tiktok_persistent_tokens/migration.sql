-- Persistent TikTok token, choice, publish and media-grant storage.
-- Additive only. Sandbox and production rows stay separated by environment.

CREATE TABLE IF NOT EXISTS "TikTokConnection" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "environment" TEXT NOT NULL,
  "openId" TEXT NOT NULL,
  "scope" TEXT NOT NULL,
  "displayName" TEXT,
  "username" TEXT,
  "avatarUrl" TEXT,
  "encryptedTokens" TEXT NOT NULL,
  "connectedAt" TIMESTAMP(3) NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TikTokConnection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TikTokConnection_userId_environment_key"
  ON "TikTokConnection"("userId", "environment");
CREATE INDEX IF NOT EXISTS "TikTokConnection_userId_idx"
  ON "TikTokConnection"("userId");

ALTER TABLE "TikTokConnection"
  ADD CONSTRAINT "TikTokConnection_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "TikTokMusicChoice" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "environment" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TikTokMusicChoice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TikTokMusicChoice_userId_environment_projectId_key"
  ON "TikTokMusicChoice"("userId", "environment", "projectId");
CREATE INDEX IF NOT EXISTS "TikTokMusicChoice_userId_idx"
  ON "TikTokMusicChoice"("userId");

ALTER TABLE "TikTokMusicChoice"
  ADD CONSTRAINT "TikTokMusicChoice_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "TikTokPublishJob" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "environment" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "publishId" TEXT,
  "status" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TikTokPublishJob_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TikTokPublishJob_userId_environment_idempotencyKey_key"
  ON "TikTokPublishJob"("userId", "environment", "idempotencyKey");
CREATE INDEX IF NOT EXISTS "TikTokPublishJob_userId_idx"
  ON "TikTokPublishJob"("userId");

ALTER TABLE "TikTokPublishJob"
  ADD CONSTRAINT "TikTokPublishJob_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "TikTokMediaGrant" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "environment" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "storageKind" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "contentType" TEXT NOT NULL DEFAULT 'video/mp4',
  "bytes" INTEGER NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TikTokMediaGrant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TikTokMediaGrant_tokenHash_key"
  ON "TikTokMediaGrant"("tokenHash");
CREATE INDEX IF NOT EXISTS "TikTokMediaGrant_userId_expiresAt_idx"
  ON "TikTokMediaGrant"("userId", "expiresAt");

ALTER TABLE "TikTokMediaGrant"
  ADD CONSTRAINT "TikTokMediaGrant_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
