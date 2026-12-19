import { NextResponse } from "next/server";
import { requireTikTokInternalUser } from "@/server/tiktok/access";
import { requestClientAccessToken } from "@/lib/tiktok/api";
import { fetchTrendingTracks } from "@/lib/tiktok/cml";
import { publicTikTokStatus, readTikTokConfig, tiktokConfigReady } from "@/lib/tiktok/config";

export async function GET() {
  const user = await requireTikTokInternalUser();
  if (user instanceof NextResponse) return user;
  const config = publicTikTokStatus();
  if (!tiktokConfigReady()) {
    return NextResponse.json({ ok: false, config, errorCode: "tiktok_not_configured" }, { status: 503 });
  }
  const token = await requestClientAccessToken(readTikTokConfig());
  if (!token.ok || !token.accessToken) {
    return NextResponse.json({
      ok: false,
      config,
      credentialsAccepted: false,
      clientTokenReceived: false,
      tokenHttpStatus: token.httpStatus,
      tokenErrorCode: token.errorCode,
    });
  }
  const trending = await fetchTrendingTracks({
    clientAccessToken: token.accessToken,
    countryCode: "NL",
    genre: "ALL",
    dateRange: "7DAY",
  });
  const first = trending.tracks[0];
  return NextResponse.json({
    ok: trending.ok,
    config,
    credentialsAccepted: true,
    clientTokenReceived: true,
    tokenHttpStatus: token.httpStatus,
    discoveryAvailable: trending.ok,
    trendingHttpStatus: trending.httpStatus,
    trendingErrorCode: trending.errorCode,
    trackCount: trending.tracks.length,
    netherlandsTrackCount: trending.countryCode === "NL" ? trending.tracks.length : 0,
    previewAvailable: Boolean(first?.previewUrl || first?.trendingSongClip?.previewUrl),
    songClipIdsAvailable: Boolean(first?.trendingSongClip?.songClipId),
    historyAvailable: Boolean(first?.trendingHistory.length),
    sample: first ? {
      title: first.title,
      artist: first.artist,
      rankPosition: first.rankPosition,
      previewUrl: first.trendingSongClip?.previewUrl || first.previewUrl,
      songClipIdPresent: Boolean(first.trendingSongClip?.songClipId),
    } : null,
  });
}
