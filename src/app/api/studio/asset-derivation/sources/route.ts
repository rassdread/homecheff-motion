import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { listAssetDerivationSources } from "@/server/studio/list-asset-derivation-sources";
import {
  customerCharacterMediaUrl,
  customerLocationMediaUrl,
  customerPropMediaUrl,
  customerUploadMediaUrl,
  isBlobStorageUrl,
} from "@/lib/studio-media-classification";

export async function GET() {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) {
    return user;
  }

  const sources = (await listAssetDerivationSources(user)).map((source) => {
    if (!isBlobStorageUrl(source.referenceImageUrl) && !isBlobStorageUrl(source.thumbnailUrl)) {
      return source;
    }
    const replacement =
      source.kind === "character"
        ? customerCharacterMediaUrl({ characterId: source.assetId, kind: "portrait" })
        : source.kind === "location"
          ? customerLocationMediaUrl(source.assetId)
          : source.kind === "prop"
            ? customerPropMediaUrl(source.assetId)
            : customerUploadMediaUrl(source.assetId);
    return {
      ...source,
      referenceImageUrl: isBlobStorageUrl(source.referenceImageUrl) ? replacement : source.referenceImageUrl,
      thumbnailUrl: isBlobStorageUrl(source.thumbnailUrl) ? replacement : source.thumbnailUrl,
      referenceStorageKey: isBlobStorageUrl(source.referenceStorageKey) ? replacement : source.referenceStorageKey,
    };
  });
  return NextResponse.json({ ok: true, sources });
}
