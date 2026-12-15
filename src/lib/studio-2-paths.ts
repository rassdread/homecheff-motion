/** Customer workspace routes that use the Studio 2.0 shell instead of the public website. */
export function isStudioWorkspacePath(pathname: string): boolean {
  return pathname.startsWith("/studio/app") || pathname.startsWith("/studio/creative");
}
