import { readFile, stat } from "node:fs/promises";
import { NextResponse } from "next/server";
import { requireTikTokInternalUser } from "@/server/tiktok/access";
import { fetchPublishStatus, initDirectPost, initDraftUpload, queryCreatorInfo, uploadVideoFile } from "@/lib/tiktok/api";
import { defaultDirectPostDraft, validateDirectPost, type DirectPostDraft } from "@/lib/tiktok/publish-rules";
import { customerMayDownloadTikTokExport, tiktokExportPolicy } from "@/lib/tiktok/export-policy";
import { tiktokTransferMethod } from "@/lib/tiktok/transfer";
import { getFreshTikTokConnection } from "@/server/tiktok/session";
import { readPublishJob, readTikTokMusicChoice, savePublishJob } from "@/server/tiktok/store";
import { localDemoVideoCandidates, prepareTikTokExport } from "@/server/tiktok/prepare-export";
import { createTikTokMediaGrant, verifyMediaUrl } from "@/server/tiktok/media-grant";
import { access } from "node:fs/promises";

async function firstExisting(files: string[]): Promise<string | null> {
  for (const file of files) {
    try {
      await access(file);
      return file;
    } catch {
      // continue
    }
  }
  return null;
}

function requestOrigin(request: Request): string {
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "127.0.0.1:3000";
  const proto = request.headers.get("x-forwarded-proto") || (host.includes("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function POST(request: Request) {
  const user = await requireTikTokInternalUser();
  if (user instanceof NextResponse) return user;
  const body = (await request.json().catch(() => null)) as {
    mode?: "draft" | "direct";
    projectId?: string;
    confirmSend?: boolean;
    idempotencyKey?: string;
    draft?: Partial<DirectPostDraft>;
    videoDurationSec?: number | null;
    mediaOrigin?: "server" | "device";
  } | null;
  const mode: "draft" | "direct" = body?.mode === "direct" ? "direct" : "draft";
  const mediaOrigin = body?.mediaOrigin === "device" ? "device" : "server";
  const transfer = tiktokTransferMethod(mediaOrigin);
  const idempotencyKey = body?.idempotencyKey || `${mode}-${body?.projectId || "default"}`;
  const existing = await readPublishJob(user.id, idempotencyKey);
  if (existing?.publishId && existing.status !== "failed") {
    return NextResponse.json({ ok: true, duplicate: true, job: existing });
  }

  const connection = await getFreshTikTokConnection(user.id);
  const source = await firstExisting(localDemoVideoCandidates());
  if (!source) {
    return NextResponse.json({ ok: false, errorCode: "source_video_missing" }, { status: 404 });
  }
  const choice = await readTikTokMusicChoice(user.id, body?.projectId || "default");
  const prepared = await prepareTikTokExport({
    userId: user.id,
    sourceVideo: source,
    removeOriginalBackgroundMusic: Boolean(choice?.songClipId),
  });
  const info = await stat(prepared.filePath);
  const policy = tiktokExportPolicy();
  const grant = transfer === "PULL_FROM_URL"
    ? await createTikTokMediaGrant({ userId: user.id, filePath: prepared.filePath, requestOrigin: requestOrigin(request) })
    : null;
  const localCheck = grant ? await verifyMediaUrl(grant.localUrl) : null;

  if (!body?.confirmSend) {
    return NextResponse.json({
      ok: true,
      prepared: true,
      sent: false,
      mode,
      bytes: info.size,
      musicSoundId: choice?.songClipId ?? null,
      watermarkAdded: prepared.watermarkAdded,
      brandingDiscountApplies: policy.brandingDiscountApplies,
      customerMayDownload: customerMayDownloadTikTokExport(),
      transfer,
      mediaUrlHost: grant ? new URL(grant.publicUrl).host : null,
      mediaExpiresAt: grant?.expiresAt ?? null,
      mediaReachable: localCheck?.ok ?? null,
      mediaRedirected: localCheck?.redirected ?? null,
      draftMusicNote: mode === "draft" ? "Music selection via Direct Post is not available on the draft upload route." : null,
      connected: Boolean(connection),
    });
  }

  if (!connection) {
    return NextResponse.json({ ok: false, errorCode: "tiktok_not_connected", prepared: true }, { status: 409 });
  }

  const neededScope = mode === "direct" ? "video.publish" : "video.upload";
  if (!connection.scope.split(",").map((item) => item.trim()).includes(neededScope)) {
    return NextResponse.json({ ok: false, errorCode: "scope_not_authorized", prepared: true }, { status: 403 });
  }

  const draft = { ...defaultDirectPostDraft(), ...(body.draft ?? {}), confirmed: true, musicSoundId: choice?.songClipId ?? body.draft?.musicSoundId ?? null };
  if (mode === "direct") {
    const creator = await queryCreatorInfo(connection.tokens.accessToken);
    if (!creator.ok || !creator.creator) {
      return NextResponse.json({ ok: false, errorCode: creator.errorCode || "creator_info_failed" }, { status: 502 });
    }
    const valid = validateDirectPost({ draft, creator: creator.creator, videoDurationSec: body.videoDurationSec ?? null });
    if (!valid.ok) {
      return NextResponse.json({ ok: false, errorCode: valid.errors[0], errors: valid.errors }, { status: 400 });
    }
  }

  if (transfer === "PULL_FROM_URL") {
    if (!grant?.publicReady) {
      return NextResponse.json({ ok: false, errorCode: "pull_domain_unverified", prepared: true }, { status: 409 });
    }
    if (!localCheck?.ok) {
      return NextResponse.json({ ok: false, errorCode: "pull_url_unreachable", prepared: true }, { status: 502 });
    }
  }

  await savePublishJob({
    userId: user.id,
    mode,
    publishId: null,
    status: "starting",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    idempotencyKey,
  });

  const init = mode === "direct"
    ? await initDirectPost({
        accessToken: connection.tokens.accessToken,
        draft,
        videoSize: info.size,
        videoUrl: grant?.publicUrl,
        transfer,
      })
    : await initDraftUpload({
        accessToken: connection.tokens.accessToken,
        videoSize: info.size,
        videoUrl: grant?.publicUrl,
        transfer,
      });
  if (!init.ok || !init.publishId || (transfer === "FILE_UPLOAD" && !init.uploadUrl)) {
    await savePublishJob({
      userId: user.id,
      mode,
      publishId: init.publishId,
      status: "failed",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      idempotencyKey,
    });
    return NextResponse.json({ ok: false, errorCode: init.errorCode || "publish_init_failed", httpStatus: init.httpStatus }, { status: 502 });
  }

  const uploaded = transfer === "FILE_UPLOAD" && init.uploadUrl
    ? await uploadVideoFile(init.uploadUrl, await readFile(prepared.filePath))
    : { ok: true, httpStatus: 200 };
  const status = await fetchPublishStatus(connection.tokens.accessToken, init.publishId);
  const job = {
    userId: user.id,
    mode,
    publishId: init.publishId,
    status: status.status || (uploaded.ok ? "PROCESSING_UPLOAD" : "failed"),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    idempotencyKey,
  };
  await savePublishJob(job);
  return NextResponse.json({
    ok: uploaded.ok,
    sent: true,
    job,
    transfer,
    uploadHttpStatus: uploaded.httpStatus,
    statusHttpStatus: status.httpStatus,
    failReason: status.failReason,
  });
}
