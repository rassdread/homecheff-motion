import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";

function hostName(value: string | null | undefined): string {
  return (value ?? "").split(",")[0]?.trim().split(":")[0]?.toLowerCase() ?? "";
}

function localTikTokTesterAllowed(input: { host: string | null; forwardedHost?: string | null }): boolean {
  if (!localCreativeFixtureEnabled()) return false;
  const databaseUrl = process.env.DATABASE_URL ?? "";
  if (!databaseUrl.includes("127.0.0.1") && !databaseUrl.includes("localhost")) return false;
  const host = hostName(input.host);
  if (host !== "localhost" && host !== "127.0.0.1") return false;
  const forwarded = hostName(input.forwardedHost);
  if (forwarded && forwarded !== "localhost" && forwarded !== "127.0.0.1") return false;
  return true;
}

export function tiktokInternalTesterAllowed(input: {
  userId: string;
  role: string;
  host: string | null;
  forwardedHost?: string | null;
}): boolean {
  if (input.role === "admin") return true;
  const allowlist = (process.env.TIKTOK_INTERNAL_TEST_USER_IDS ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (allowlist.includes(input.userId)) return true;
  return localTikTokTesterAllowed({
    host: input.host,
    forwardedHost: input.forwardedHost,
  });
}
