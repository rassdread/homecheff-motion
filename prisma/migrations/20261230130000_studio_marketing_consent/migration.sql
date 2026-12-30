CREATE TABLE "StudioMarketingConsent" (
  "userId" TEXT PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE,
  "policy" INTEGER NOT NULL,
  "grantedAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "adClick" TEXT,
  CONSTRAINT "StudioMarketingConsent_choice_check" CHECK (
    ("grantedAt" IS NOT NULL AND "expiresAt" IS NOT NULL AND "expiresAt" > "grantedAt" AND "revokedAt" IS NULL)
    OR ("grantedAt" IS NULL AND "expiresAt" IS NULL AND "revokedAt" IS NOT NULL AND "adClick" IS NULL)
  )
);

CREATE TABLE "StudioMarketingDelivery" (
  "eventId" TEXT PRIMARY KEY,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "claimedUntil" TIMESTAMP(3) NOT NULL,
  "deliveredAt" TIMESTAMP(3)
);

CREATE TABLE "StudioMarketingCheckout" (
  "sessionId" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "agent" TEXT NOT NULL,
  "path" TEXT NOT NULL,
  "grantedAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "StudioMarketingCheckout_expiresAt_idx" ON "StudioMarketingCheckout"("expiresAt");
