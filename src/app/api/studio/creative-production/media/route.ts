import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { assetMediaResponse, mediaResponse, sceneMediaResponse, stemMediaResponse } from "@/app/api/studio/creative-production/route";

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const url = new URL(request.url);
  const projectId = url.searchParams.get("projectId")?.trim() ?? "";
  const stem = url.searchParams.get("stem");
  if (stem) {
    if (!projectId) return NextResponse.json({ ok: false }, { status: 400 });
    return stemMediaResponse(request, projectId, stem, user.id);
  }
  if (url.searchParams.get("scene") === "prepared") {
    if (!projectId) return NextResponse.json({ ok: false }, { status: 400 });
    return sceneMediaResponse(projectId, user.id);
  }
  const version = Number(url.searchParams.get("version") ?? "0");
  if (!projectId || !version) return NextResponse.json({ ok: false }, { status: 400 });
  const asset = url.searchParams.get("asset");
  if (asset) return assetMediaResponse(request, projectId, version, asset, user.id);
  return mediaResponse(request, projectId, version, user.id);
}

export async function HEAD(request: Request) {
  const headers = new Headers(request.headers);
  headers.set("range", "bytes=0-0");
  const response = await GET(new Request(request.url, { method: "GET", headers }));
  return new NextResponse(null, { status: response.status, headers: response.headers });
}
