import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { localOwnerFromReviewToken, localOwnerReviewAllowed } from "@/server/studio/local-owner-review";
import { verifyReviewToken } from "@/server/studio/live-notification-store";
import { EPISODE_3_PROJECT_ID, episode3ReferenceFile } from "@/lib/studio-episode-3-demy-references";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Ctx) {
  if (!localOwnerReviewAllowed({
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
  })) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const { id } = await context.params;
  const url = new URL(request.url);
  const projectId = url.searchParams.get("projectId")?.trim() ?? "";
  const token = url.searchParams.get("token")?.trim() ?? "";
  if (projectId !== EPISODE_3_PROJECT_ID) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const user = await requireActiveUser();
  const local = user instanceof NextResponse
    ? await localOwnerFromReviewToken({
      host: request.headers.get("host"),
      forwardedHost: request.headers.get("x-forwarded-host"),
      token,
      projectId,
    })
    : user;
  if (!local) return user instanceof NextResponse ? user : NextResponse.json({ error: "Not found." }, { status: 404 });
  if (token && !verifyReviewToken(token, local.id, projectId)) {
    return NextResponse.json({ error: "Not found." }, { status: 403 });
  }
  const file = episode3ReferenceFile(id);
  if (!file) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const bytes = await readFile(file).catch(() => null);
  if (!bytes) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
    },
  });
}
