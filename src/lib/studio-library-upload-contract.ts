/** The Vercel Function body limit is 4.5 MB by default, including form overhead. */
export const STUDIO_LIBRARY_BODY_UPLOAD_THRESHOLD = 4_000_000;
/** Phase 5.84 only: the direct transport supports MP4s up to 64 MiB. */
export const STUDIO_LIBRARY_DIRECT_MP4_MAX_BYTES = 64 * 1024 * 1024;
export const STUDIO_LIBRARY_DIRECT_MP4_MIME = "video/mp4";
export const STUDIO_LIBRARY_DIRECT_UPLOAD_URL = "/api/studio/library/media/direct-upload";

export function isStudioLibraryMp4Name(name: unknown): name is string {
  return typeof name === "string" && /\.mp4$/i.test(name) && name.length <= 255;
}

export function shouldUploadStudioLibraryMp4Directly(file: Pick<File, "name" | "size">): boolean {
  return file.size > STUDIO_LIBRARY_BODY_UPLOAD_THRESHOLD && /\.mp4$/i.test(file.name);
}

export function directStudioLibraryMp4Path(ownerId: string, uploadId: string): string | null {
  if (!/^[a-z0-9_-]{1,128}$/i.test(ownerId) || !/^lc[a-f0-9]{32}$/.test(uploadId)) return null;
  return `production/${ownerId}/library-direct/${uploadId}.mp4`;
}

/** Only use on metadata returned by the authenticated private store's pathname lookup. */
export function matchesDirectStudioLibraryBlobUrl(url: URL, pathname: string): boolean {
  return url.protocol === "https:" && !url.port &&
    /^[a-z0-9-]+\.private\.blob\.vercel-storage\.com$/i.test(url.hostname) &&
    url.pathname === `/${pathname}` && !url.username && !url.password && !url.search && !url.hash;
}

export function isStudioLibraryMp4Header(bytes: Uint8Array): boolean {
  // Match existing library MP4 magic: ISO BMFF with a leading file-type box.
  return bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
}
