import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { contentDispositionHeader } from "@/lib/content-disposition";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { resolveAcceptanceMedia } from "@/lib/studio-acceptance-media";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ name: string }> };

export async function GET(request: Request, context: Ctx) {
  if (!localCreativeFixtureEnabled()) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const { name } = await context.params;
  const media = resolveAcceptanceMedia(process.env.HC_ACCEPTANCE_MEDIA_DIR ?? "", name);
  if (!media) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const info = await stat(media.file).catch(() => null);
  if (!info?.isFile()) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const download = new URL(request.url).searchParams.get("download") === "1";
  const headers = new Headers({
    "Content-Type": media.mime,
    "Cache-Control": "private, no-store",
    "Accept-Ranges": "bytes",
    "Content-Disposition": contentDispositionHeader(download ? "attachment" : "inline", name),
  });
  const match = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (match) {
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : info.size - 1;
    if (start > end || end >= info.size) {
      headers.set("Content-Range", `bytes */${info.size}`);
      return new NextResponse(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${info.size}`);
    headers.set("Content-Length", String(end - start + 1));
    const stream = createReadStream(media.file, { start, end });
    return new NextResponse(Readable.toWeb(stream) as ReadableStream, { status: 206, headers });
  }
  headers.set("Content-Length", String(info.size));
  const stream = createReadStream(media.file);
  return new NextResponse(Readable.toWeb(stream) as ReadableStream, { headers });
}
