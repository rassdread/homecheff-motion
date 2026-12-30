-- Leave earlier productions unknown rather than reconstruct a start from an export or a retry.
ALTER TABLE "StudioGenerationJob" ADD COLUMN "firstProductionStartedAt" TIMESTAMP(3);
