import { isCustomerMediaPath } from "@/lib/studio-media-classification";
import { resolveCustomerSuppliedMediaUrl } from "@/server/studio/owned-media";

const CUSTOMER_MEDIA_PATH = /\/api\/studio\/[^\s"'\\]+/g;

export async function persistOwnedMediaUrl(ownerId: string, value: string | null | undefined): Promise<string | null> {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return trimmed;
  if (!isCustomerMediaPath(trimmed)) return trimmed;
  return (await resolveCustomerSuppliedMediaUrl(ownerId, trimmed)) ?? trimmed;
}

export async function persistCustomerMediaText(ownerId: string, value: string | null | undefined): Promise<string> {
  const text = value ?? "";
  const matches = [...text.matchAll(CUSTOMER_MEDIA_PATH)].map((match) => match[0]);
  if (matches.length === 0) return text;
  let next = text;
  for (const path of [...new Set(matches)]) {
    if (!isCustomerMediaPath(path)) continue;
    const stored = await resolveCustomerSuppliedMediaUrl(ownerId, path);
    if (stored) next = next.split(path).join(stored);
  }
  return next;
}
