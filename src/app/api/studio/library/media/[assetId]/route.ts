import { requestLibraryExport, requestLibraryVision } from "@/lib/video-worker-client";
import { isVideoRenderWorkerMode } from "@/lib/video-render-mode";
import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { contentDispositionHeader } from "@/lib/content-disposition";
import { mediaDocumentWatchPath } from "@/lib/studio-2-access";
import { requireActiveUser } from "@/server/auth/permissions";
import { privateImageThumb, wantsPrivateThumb } from "@/server/studio/private-thumb";
import { getLibraryAssetForOwner } from "@/server/studio-library/library-asset-service";
import { serializeLibraryAsset } from "@/server/studio-library/serialize";
import {
  deriveCustomerMedia,
  readCustomerMediaEdit,
  recordAnalysisChoice,
  resolveStoredMediaFile,
  saveCustomerMediaEdit,
  readLocalVision,
  startCustomerMediaExport,
} from "@/server/studio/studio-2-media-store";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ assetId: string }> };

export async function GET(request: Request, context: Ctx) {
  const { assetId } = await context.params;
  const url = new URL(request.url);
  const watch = mediaDocumentWatchPath({
    assetId,
    accept: request.headers.get("accept") ?? "",
    edit: url.searchParams.get("edit"),
    download: url.searchParams.get("download"),
    range: request.headers.get("range"),
  });
  if (watch) {
    return new NextResponse(null, { status: 307, headers: { Location: watch } });
  }
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  if (new URL(request.url).searchParams.get("edit") === "1") {
    const recipe = await readCustomerMediaEdit(user.id, assetId, url.searchParams.get("projectId"), Number(url.searchParams.get("version")));
    if (!recipe) return NextResponse.json({ error: "Not found.", code: "not_found" }, { status: 404 });
    return NextResponse.json(recipe);
  }
  const asset = await getLibraryAssetForOwner(assetId, user.id);
  if (!asset) {
    return NextResponse.json({ error: "Not found.", code: "not_found" }, { status: 404 });
  }
  if (asset.backingStore !== "local_media") {
    const stored = asset.downloadUrl?.trim() || asset.previewUrl?.trim() || "";
    const { isBlobStorageUrl } = await import("@/lib/studio-media-classification");
    const { fetchStudioBlob } = await import("@/lib/vercel-blob-config");
    if (!stored || !isBlobStorageUrl(stored)) {
      return NextResponse.json({ error: "Not found.", code: "not_found" }, { status: 404 });
    }
    const download = new URL(request.url).searchParams.get("download") === "1";
    if (wantsPrivateThumb(request) && (asset.mimeType || "").startsWith("image/")) {
      const upstream = await fetchStudioBlob(stored);
      if (!upstream.ok || !upstream.body) {
        return NextResponse.json({ error: "Not found.", code: "not_found" }, { status: 404 });
      }
      const thumb = await privateImageThumb(Buffer.from(await upstream.arrayBuffer()));
      return new NextResponse(new Uint8Array(thumb), {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": "private, max-age=3600",
          "Content-Disposition": contentDispositionHeader("inline", asset.title),
        },
      });
    }
    const upstream = await fetchStudioBlob(stored, request.headers.get("range"));
    if ((!upstream.ok && upstream.status !== 206) || !upstream.body) {
      return NextResponse.json({ error: "Not found.", code: "not_found" }, { status: 404 });
    }
    const headers = new Headers({
      "Content-Type": upstream.headers.get("content-type") || asset.mimeType || "application/octet-stream",
      "Cache-Control": "private, no-store",
      "Accept-Ranges": "bytes",
      "Content-Disposition": contentDispositionHeader(download ? "attachment" : "inline", asset.title),
    });
    const length = upstream.headers.get("content-length");
    const contentRange = upstream.headers.get("content-range");
    if (length) headers.set("Content-Length", length);
    if (contentRange) headers.set("Content-Range", contentRange);
    return new NextResponse(upstream.body, { status: upstream.status === 206 ? 206 : 200, headers });
  }
  const file = resolveStoredMediaFile(asset.storageKey, user.id);
  if (!file) return NextResponse.json({ error: "Not found.", code: "not_found" }, { status: 404 });
  const bytes = await readFile(file);
  if (wantsPrivateThumb(request) && (asset.mimeType || "").startsWith("image/")) {
    const thumb = await privateImageThumb(bytes);
    return new NextResponse(new Uint8Array(thumb), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, max-age=3600",
        "Content-Disposition": contentDispositionHeader("inline", asset.title),
      },
    });
  }
  const download = new URL(request.url).searchParams.get("download") === "1";
  const headers = new Headers({
    "Content-Type": asset.mimeType || "application/octet-stream",
    "Cache-Control": "private, no-store",
    "Accept-Ranges": "bytes",
    "Content-Disposition": contentDispositionHeader(download ? "attachment" : "inline", asset.title),
  });
  const match = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (match) {
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : bytes.length - 1;
    if (start > end || end >= bytes.length) {
      headers.set("Content-Range", `bytes */${bytes.length}`);
      return new NextResponse(null, { status: 416, headers });
    }
    const slice = bytes.subarray(start, end + 1);
    headers.set("Content-Range", `bytes ${start}-${end}/${bytes.length}`);
    headers.set("Content-Length", String(slice.length));
    return new NextResponse(new Uint8Array(slice), { status: 206, headers });
  }
  headers.set("Content-Length", String(bytes.length));
  return new NextResponse(new Uint8Array(bytes), { headers });
}

export async function HEAD(request: Request, context: Ctx) {
  const headers = new Headers(request.headers);
  headers.set("range", "bytes=0-0");
  const response = await GET(new Request(request.url, { method: "GET", headers }), context);
  return new NextResponse(null, { status: response.status, headers: response.headers });
}

export async function POST(request: Request, context: Ctx) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const { assetId } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ code: "validation", messageNl: "De opdracht is ongeldig." }, { status: 400 });
  }
  if (body.op === "voice-options" || body.op === "voice-quote" || body.op === "voice-order") {
    const { editorVoice } = await import("@/server/studio/editor-voice");
    return editorVoice(user, assetId, body);
  }
  if (body.confirm === true || body.confirm === false) {
    const choice = await recordAnalysisChoice({ ownerId: user.id, assetId, confirm: body.confirm });
    if (!choice.ok) return NextResponse.json({ code: "not_found" }, { status: choice.status });
    return NextResponse.json(choice);
  }
  if (body.edit && typeof body.edit === "object") {
    const saved = await saveCustomerMediaEdit(user.id, assetId, body.edit);
    if (!saved.ok) return NextResponse.json({ code: "not_found" }, { status: saved.status });
    return NextResponse.json(saved);
  }
  if (body.op === "local-vision") {
    if (isVideoRenderWorkerMode()) {
      try { return NextResponse.json(await requestLibraryVision(user.id, assetId)); }
      catch { return NextResponse.json({ code: "vision_unavailable" }, { status: 503 }); }
    }
    const vision = await readLocalVision(user.id, assetId);
    if (!vision.ok) return NextResponse.json({ code: "not_found" }, { status: vision.status });
    return NextResponse.json(vision);
  }
  if (body.op === "export") {
    const input = {
      ownerId: user.id,
      assetId,
      exportKey: typeof body.exportKey === "string" ? body.exportKey : "",
      clean: body.clean === true,
      origin: body.origin,
    };
    if (isVideoRenderWorkerMode()) {
      try {
        const result = await requestLibraryExport(input);
        return NextResponse.json(result, { status: result.status === "ready" ? 200 : 202 });
      } catch {
        return NextResponse.json({ code: "export_failed", messageNl: "Export niet bevestigd. Controleer de voortgang." }, { status: 503 });
      }
    }
    const started = await startCustomerMediaExport(input);
    if (!started.ok) return NextResponse.json({ code: "export_failed", messageNl: started.messageNl }, { status: started.status });
    return NextResponse.json(started, { status: started.status === "ready" ? 200 : 202 });
  }
  const op = body.op;
  if (op !== "crop" && op !== "frame" && op !== "trim" && op !== "audio") {
    return NextResponse.json({ code: "validation", messageNl: "Deze bewerking kennen we niet." }, { status: 400 });
  }
  try {
    const derived = await deriveCustomerMedia({
      ownerId: user.id,
      assetId,
      op,
      crop: op === "crop" ? { left: body.left, top: body.top, width: body.width, height: body.height } : undefined,
    });
    if (!derived.ok) return NextResponse.json({ code: "derive_failed", messageNl: derived.messageNl }, { status: derived.status });
    return NextResponse.json({ asset: serializeLibraryAsset(derived.asset) }, { status: 201 });
  } catch {
    return NextResponse.json({ code: "derive_failed", messageNl: "Het origineel is bewaard. De nieuwe versie is niet gemaakt." }, { status: 500 });
  }
}
