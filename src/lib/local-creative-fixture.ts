/**
 * Local acceptance fixtures.
 * A copied variable on Vercel or Render stays off.
 * The owner's local `next start` does not set those host variables, so inspection keeps working.
 */
export function localCreativeFixtureEnabled(): boolean {
  if (process.env.HC_LOCAL_CREATIVE_FIXTURE !== "1") return false;
  if (process.env.VERCEL === "1") return false;
  if (process.env.RENDER === "true") return false;
  return true;
}
