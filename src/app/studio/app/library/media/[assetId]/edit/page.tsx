"use client";

import { useParams } from "next/navigation";
import { MediaEditor } from "@/components/studio-2/media-editor";

export default function MediaEditPage() {
  const params = useParams<{ assetId: string }>();
  return <MediaEditor key={params.assetId} assetId={params.assetId} />;
}
