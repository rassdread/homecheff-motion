import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { getLibraryAssetForOwner } from "@/server/studio-library/library-asset-service";
import { serializeLibraryAsset } from "@/server/studio-library/serialize";
import { deriveCustomerMedia, recordAnalysisChoice, resolveStoredMediaFile } from "@/server/studio/studio-2-media-store";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ assetId: string }> };

export async function GET(request: Request, context: Ctx) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const { assetId } = await context.params;
  const asset = await getLibraryAssetForOwner(assetId, user.id);
  if (!asset || asset.backingStore !== "local_media") {
    return NextResponse.json({ error: "Not found.", code: "not_found" }, { status: 404 });
  }
  const file = resolveStoredMediaFile(asset.storageKey, user.id);
  if (!file) return NextResponse.json({ error: "Not found.", code: "not_found" }, { status: 404 });
  const bytes = await readFile(file);
  const download = new URL(request.url).searchParams.get("download") === "1";
  const name = asset.title.replace(/[\r\n"]/g, "").slice(0, 80) || "bestand";
  const headers = new Headers({
    "Content-Type": asset.mimeType || "application/octet-stream",
    "Cache-Control": "private, no-store",
    "Accept-Ranges": "bytes",
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${name}"`,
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
  if (body.confirm === true || body.confirm === false) {
    const choice = await recordAnalysisChoice({ ownerId: user.id, assetId, confirm: body.confirm });
    if (!choice.ok) return NextResponse.json({ code: "not_found" }, { status: choice.status });
    return NextResponse.json(choice);
  }
  const op = body.op;
  if (op !== "crop" && op !== "frame" && op !== "trim" && op !== "audio") {
    return NextResponse.json({ code: "validation", messageNl: "Deze bewerking kennen we niet." }, { status: 400 });
  }
  try {
    const derived = await deriveCustomerMedia({ ownerId: user.id, assetId, op });
    if (!derived.ok) return NextResponse.json({ code: "derive_failed", messageNl: derived.messageNl }, { status: derived.status });
    return NextResponse.json({ asset: serializeLibraryAsset(derived.asset) }, { status: 201 });
  } catch {
    return NextResponse.json({ code: "derive_failed", messageNl: "Het origineel is bewaard. De nieuwe versie is niet gemaakt." }, { status: 500 });
  }
}
