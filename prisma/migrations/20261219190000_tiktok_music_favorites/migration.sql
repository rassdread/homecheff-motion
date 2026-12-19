-- Per-user TikTok music favorites. Additive only.
-- Sandbox and production rows stay separated by environment.

CREATE TABLE IF NOT EXISTS "TikTokMusicFavorite" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "environment" TEXT NOT NULL,
  "ids" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TikTokMusicFavorite_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TikTokMusicFavorite_userId_environment_key"
  ON "TikTokMusicFavorite"("userId", "environment");
CREATE INDEX IF NOT EXISTS "TikTokMusicFavorite_userId_idx"
  ON "TikTokMusicFavorite"("userId");

ALTER TABLE "TikTokMusicFavorite"
  ADD CONSTRAINT "TikTokMusicFavorite_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
