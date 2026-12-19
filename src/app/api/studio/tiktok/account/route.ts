import { NextResponse } from "next/server";
import { requireTikTokInternalUser } from "@/server/tiktok/access";
import { revokeUserAccessToken } from "@/lib/tiktok/api";
import { publicTikTokStatus, readTikTokConfig } from "@/lib/tiktok/config";
import { deleteTikTokConnection } from "@/server/tiktok/store";
import { getFreshTikTokConnection, publicConnectionView } from "@/server/tiktok/session";

export async function GET() {
  const user = await requireTikTokInternalUser();
  if (user instanceof NextResponse) return user;
  const connection = await getFreshTikTokConnection(user.id);
  return NextResponse.json({
    ok: true,
    config: publicTikTokStatus(),
    account: publicConnectionView(connection),
  });
}

export async function DELETE() {
  const user = await requireTikTokInternalUser();
  if (user instanceof NextResponse) return user;
  const connection = await getFreshTikTokConnection(user.id);
  if (connection) {
    await revokeUserAccessToken(readTikTokConfig(), connection.tokens.accessToken).catch(() => undefined);
    await deleteTikTokConnection(user.id);
  }
  return NextResponse.json({ ok: true, account: publicConnectionView(null) });
}
