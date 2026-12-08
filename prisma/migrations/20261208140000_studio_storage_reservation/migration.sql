-- Additive storage measurement and in-flight reservation. Does not delete user files.

CREATE TABLE IF NOT EXISTS "StudioStorageObject" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "bytes" BIGINT,
  "temporary" BOOLEAN NOT NULL DEFAULT false,
  "measuredAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StudioStorageObject_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StudioStorageObject_userId_storageKey_key"
  ON "StudioStorageObject"("userId", "storageKey");
CREATE INDEX IF NOT EXISTS "StudioStorageObject_userId_idx"
  ON "StudioStorageObject"("userId");

ALTER TABLE "StudioStorageObject"
  ADD CONSTRAINT "StudioStorageObject_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "StudioAccount"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "StudioStorageReservation" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "bytes" BIGINT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'HELD',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StudioStorageReservation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "StudioStorageReservation_userId_status_idx"
  ON "StudioStorageReservation"("userId", "status");

ALTER TABLE "StudioStorageReservation"
  ADD CONSTRAINT "StudioStorageReservation_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "StudioAccount"("userId") ON DELETE CASCADE ON UPDATE CASCADE;
