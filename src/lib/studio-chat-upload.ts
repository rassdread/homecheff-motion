import { shouldUploadStudioLibraryMp4Directly, uploadStudioLibraryMp4, type StudioLibraryUploadResult } from "./studio-library-upload-client";

type SavedAsset = StudioLibraryUploadResult["asset"];

export async function uploadStudioLibraryMedia(file: File, onProgress: (percentage: number) => void, en = false): Promise<SavedAsset> {
  const fallback = en ? "Could not save this file. Select it again to retry." : "Opslaan is mislukt. Selecteer het bestand opnieuw om het nogmaals te proberen.";
  if (shouldUploadStudioLibraryMp4Directly(file)) {
    const result = await uploadStudioLibraryMp4(file, { onProgress: ({ percentage }) => onProgress(percentage) });
    return result.asset;
  }
  if (file.size > 4 * 1024 * 1024) {
    throw new Error(en
      ? "Only MP4 supports large uploads here. Choose an MP4 video or a file under 4 MiB."
      : "Alleen MP4 ondersteunt hier grote uploads. Kies een MP4-video of een bestand onder 4 MiB.");
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/studio/library/media");
    xhr.responseType = "json";
    xhr.timeout = 120_000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(100 * event.loaded / event.total);
    };
    xhr.upload.onload = () => onProgress(100);
    xhr.onload = () => {
      const body = xhr.response as (Partial<StudioLibraryUploadResult> & { messageNl?: string }) | null;
      if (xhr.status >= 200 && xhr.status < 300 && body?.asset?.id) resolve(body.asset);
      else reject(new Error(body?.messageNl || (xhr.status === 401
        ? (en ? "Sign in to upload a file." : "Log in om een bestand toe te voegen.")
        : fallback)));
    };
    xhr.onerror = xhr.ontimeout = xhr.onabort = () => reject(new Error(fallback));
    const form = new FormData();
    form.set("file", file);
    xhr.send(form);
  });
}
