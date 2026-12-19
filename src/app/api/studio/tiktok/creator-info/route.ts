import { NextResponse } from "next/server";
import { requireTikTokInternalUser } from "@/server/tiktok/access";
import { queryCreatorInfo } from "@/lib/tiktok/api";
import { getFreshTikTokConnection } from "@/server/tiktok/session";

export async function POST() {
  const user = await requireTikTokInternalUser();
  if (user instanceof NextResponse) return user;
  const connection = await getFreshTikTokConnection(user.id);
  if (!connection) {
    return NextResponse.json({ ok: false, errorCode: "tiktok_not_connected" }, { status: 409 });
  }
  if (!connection.scope.split(",").map((item) => item.trim()).includes("video.publish")) {
    return NextResponse.json({ ok: false, errorCode: "scope_not_authorized" }, { status: 403 });
  }
  const result = await queryCreatorInfo(connection.tokens.accessToken);
  return NextResponse.json(result, { status: result.ok ? 200 : result.httpStatus || 502 });
}
