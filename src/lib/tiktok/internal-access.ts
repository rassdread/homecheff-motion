import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";

function hostName(value: string | null | undefined): string {
  return (value ?? "").split(",")[0]?.trim().split(":")[0]?.toLowerCase() ?? "";
}

function csvEnv(name: string): string[] {
  return (process.env[name] ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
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
  email?: string | null;
  host: string | null;
  forwardedHost?: string | null;
}): boolean {
  if (input.role === "admin") return true;
  if (csvEnv("TIKTOK_INTERNAL_TEST_USER_IDS").includes(input.userId)) return true;
  const email = (input.email ?? "").trim().toLowerCase();
  if (email && csvEnv("TIKTOK_INTERNAL_TEST_EMAILS").map((item) => item.toLowerCase()).includes(email)) {
    return true;
  }
  return localTikTokTesterAllowed({
    host: input.host,
    forwardedHost: input.forwardedHost,
  });
}
