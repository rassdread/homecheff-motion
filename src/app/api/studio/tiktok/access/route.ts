import { NextResponse } from "next/server";
import { tiktokInternalAccessState } from "@/server/tiktok/access";

export async function GET() {
  const state = await tiktokInternalAccessState();
  if (!state.authenticated) {
    return NextResponse.json({ allowed: false }, { status: 401 });
  }
  return NextResponse.json({ allowed: state.allowed });
}
