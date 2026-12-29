import { isAbsolute, join } from "node:path";

/** Git worktrees do not carry the original (ignored) certification media. */
export function studioTestMediaPath(...parts: string[]): string {
  const root = process.env.STUDIO_TEST_MEDIA_ROOT?.trim();
  if (root && !isAbsolute(root)) throw new Error("STUDIO_TEST_MEDIA_ROOT must be an absolute path");
  return join(root || process.cwd(), ...parts);
}
