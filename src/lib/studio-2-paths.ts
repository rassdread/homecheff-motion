const WORKSPACE_PREFIXES = [
  "/studio/app",
  "/studio/creative",
  "/studio/characters",
  "/studio/assets",
  "/studio/locations",
  "/studio/worlds",
  "/studio/props",
  "/studio/storyboards",
  "/studio/photo-video",
  "/studio/my-studio",
  "/studio/account",
  "/studio/workspace",
  "/videos",
  "/account",
  "/login",
  "/signup",
  "/auth/sso/error",
];

/** Customer routes that use the Studio 2.0 shell instead of the public website. */
export function isStudioWorkspacePath(pathname: string): boolean {
  return WORKSPACE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
