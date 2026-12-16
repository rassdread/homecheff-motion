"use client";

import { useParams } from "next/navigation";
import { MediaWatch } from "@/components/studio-2/media-watch";

export default function MediaWatchPage() {
  const params = useParams<{ assetId: string }>();
  return <MediaWatch assetId={params.assetId} />;
}
