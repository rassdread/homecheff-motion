import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireTikTokInternalUser } from "@/server/tiktok/access";
import { customerMayDownloadTikTokExport } from "@/lib/tiktok/export-policy";
import { localDemoVideoCandidates, prepareTikTokExport } from "@/server/tiktok/prepare-export";
import { readTikTokMusicChoice } from "@/server/tiktok/store";
import { access } from "node:fs/promises";

export async function GET(request: Request) {
  const user = await requireTikTokInternalUser();
  if (user instanceof NextResponse) return user;
  const url = new URL(request.url);
  if (url.searchParams.get("download") === "1" && !customerMayDownloadTikTokExport()) {
    return NextResponse.json({ error: "TikTok export download is not available.", code: "unauthorized_clean_download" }, { status: 403 });
  }
  let source: string | null = null;
  for (const candidate of localDemoVideoCandidates()) {
    try {
      await access(candidate);
      source = candidate;
      break;
    } catch {
      // continue
    }
  }
  if (!source) return NextResponse.json({ error: "No local preview source.", code: "source_video_missing" }, { status: 404 });
  const choice = await readTikTokMusicChoice(user.id, "default");
  let prepared;
  try {
    prepared = await prepareTikTokExport({
      userId: user.id,
      sourceVideo: source,
      removeOriginalBackgroundMusic: Boolean(choice?.songClipId),
    });
  } catch {
    return NextResponse.json({ error: "TikTok export preview is unavailable.", code: "tiktok_export_prepare_failed" }, { status: 500 });
  }
  const info = await stat(prepared.filePath);
  const stream = createReadStream(prepared.filePath);
  return new NextResponse(stream as unknown as BodyInit, {
    headers: {
      "Content-Type": "video/mp4",
      "Content-Length": String(info.size),
      "Cache-Control": "private, no-store",
      "X-TikTok-Export": path.basename(prepared.filePath),
    },
  });
}
