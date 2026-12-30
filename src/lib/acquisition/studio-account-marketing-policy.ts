export const STUDIO_ACCOUNT_MARKETING_POLICY = 1;
const GRANT_DURATION_MS = 30 * 86_400_000;

export type StudioMarketingChoice = "grant" | "withdraw";
type ChoiceRecord = {
  policy: number;
  grantedAt: Date | null;
  expiresAt: Date | null;
  revokedAt: Date | null;
};

export function studioMarketingChoiceRecord(choice: StudioMarketingChoice, now: Date): ChoiceRecord {
  return choice === "grant"
    ? { policy: STUDIO_ACCOUNT_MARKETING_POLICY, grantedAt: now, expiresAt: new Date(now.getTime() + GRANT_DURATION_MS), revokedAt: null }
    : { policy: STUDIO_ACCOUNT_MARKETING_POLICY, grantedAt: null, expiresAt: null, revokedAt: now };
}

/** Re-read at dispatch; an event before the grant or after withdrawal cannot be sent. */
export function permitsStudioMarketing(record: ChoiceRecord | null, occurredAt: Date, now: Date) {
  return Boolean(record?.policy === STUDIO_ACCOUNT_MARKETING_POLICY
    && !record.revokedAt && record.grantedAt && record.expiresAt
    && record.grantedAt <= occurredAt && occurredAt <= now && now < record.expiresAt);
}
