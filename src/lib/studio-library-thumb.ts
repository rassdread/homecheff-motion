/** Authenticated thumbnail URLs for private library previews. */

export function studioLibraryThumbUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (
    url.includes("/api/studio/library/media/")
    || url.includes("/api/studio/characters/")
    || url.includes("/api/studio/uploads/")
  ) {
    return `${url}${url.includes("?") ? "&" : "?"}variant=thumb`;
  }
  return url;
}
