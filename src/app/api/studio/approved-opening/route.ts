import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { contentDispositionHeader } from "@/lib/content-disposition";
import { requireActiveUser } from "@/server/auth/permissions";
import { POT_ACCEPT_LABEL, TERRACE_ACCEPT_LABEL } from "@/lib/studio-2-layer-quote";
import { OPENING_CLIP_LABEL } from "@/lib/studio-2-opening-motion";
import { approvedOpeningDir, confirmPotEdit, localPotGate, potEditAllowed } from "@/server/studio/opening-pot-edit";
import { confirmTerraceEdit, localTerraceGate } from "@/server/studio/opening-paving";
import { confirmOpeningClip, localOpeningClipGate, terraceResultReady, writeOpeningClipDryRun } from "@/server/studio/opening-clip";

export const runtime = "nodejs";
export const maxDuration = 300;

const FILES = new Set(["opening.png", "mask-full.png", "legs-crop.png", "original.png", "protected.png", "protected-legs.png", "terrace-full.png", "terrace-crop.png", "terrace-mask.png", "terrace-result.png", "opening-last-frame.png", "opening-usable-frame.png", "opening-5.60.mp4", "opening-plus-entrance.mp4", "entrance-plate.png", "onder-de-lampen-preview-v2.mp4", "onder-de-lampen-preview-v4.mp4", "onder-de-lampen-clean-v4.mp4", "onder-de-lampen-branded-v4.mp4", "onder-de-lampen-subtitled-v4.mp4", "onder-de-lampen-preview-v5.mp4", "onder-de-lampen-clean-v5.mp4", "onder-de-lampen-branded-v5.mp4", "onder-de-lampen-subtitled-v5.mp4", "onder-de-lampen-preview-v6.mp4", "onder-de-lampen-clean-v6.mp4", "onder-de-lampen-branded-v6.mp4", "onder-de-lampen-subtitled-v6.mp4", "onder-de-lampen-preview-v6-long.mp4", "onder-de-lampen-clean-v6-long.mp4", "onder-de-lampen-branded-v6-long.mp4", "onder-de-lampen-subtitled-v6-long.mp4", "onder-de-lampen-preview-v7.mp4", "onder-de-lampen-clean-v7.mp4", "onder-de-lampen-branded-v7.mp4", "onder-de-lampen-subtitled-v7.mp4", "onder-de-lampen-subonly-v7.mp4", "onder-de-lampen-preview-v7-long.mp4", "onder-de-lampen-clean-v7-long.mp4", "onder-de-lampen-branded-v7-long.mp4", "onder-de-lampen-subtitled-v7-long.mp4", "onder-de-lampen-audio-v7.wav", "onder-de-lampen-nl-v7.srt", "onder-de-lampen-cover-v7.jpg", "onder-de-lampen-timeline-v7.json", "onder-de-lampen-preview-v71.mp4", "onder-de-lampen-clean-v71.mp4", "onder-de-lampen-branded-v71.mp4", "onder-de-lampen-subtitled-v71.mp4", "onder-de-lampen-subonly-v71.mp4", "onder-de-lampen-audio-v71.wav", "onder-de-lampen-dialogue-v71.wav", "onder-de-lampen-music-v71.wav", "onder-de-lampen-effects-v71.wav", "onder-de-lampen-ambience-v71.wav", "onder-de-lampen-nl-v71.srt", "onder-de-lampen-cover-v71.jpg", "onder-de-lampen-timeline-v71.json", "onder-de-lampen-audio-provenance-v71.json", "onder-de-lampen-compare-v7-v71-hello.mp4", "onder-de-lampen-compare-v7-v71-twenty.mp4", "onder-de-lampen-compare-v7-v71-self.mp4", "onder-de-lampen-compare-v7-v71-cheff.mp4", "onder-de-lampen-compare-v7-v71-bow.mp4", "onder-de-lampen-compare-v7-v71-no.mp4", "onder-de-lampen-compare-v7-v71-close.mp4", "onder-de-lampen-preview-v72.mp4", "onder-de-lampen-clean-v72.mp4", "onder-de-lampen-branded-v72.mp4", "onder-de-lampen-subtitled-v72.mp4", "onder-de-lampen-subonly-v72.mp4", "onder-de-lampen-audio-v72.wav", "onder-de-lampen-nl-v72.srt", "onder-de-lampen-cover-v72.jpg", "onder-de-lampen-timeline-v72.json", "onder-de-lampen-sergio-close-v71.mp4", "onder-de-lampen-sergio-close-v72.mp4", "onder-de-lampen-compare-v71-v72-close.mp4", "onder-de-lampen-sergio-face-v71.jpg", "onder-de-lampen-sergio-face-v72.jpg", "onder-de-lampen-preview-v73.mp4", "onder-de-lampen-clean-v73.mp4", "onder-de-lampen-branded-v73.mp4", "onder-de-lampen-subtitled-v73.mp4", "onder-de-lampen-subonly-v73.mp4", "onder-de-lampen-zonder-studio-v73.mp4", "onder-de-lampen-audio-v73.wav", "onder-de-lampen-dialogue-v73.wav", "onder-de-lampen-music-v73.wav", "onder-de-lampen-effects-v73.wav", "onder-de-lampen-ambience-v73.wav", "onder-de-lampen-nl-v73.srt", "onder-de-lampen-cover-v73.jpg", "onder-de-lampen-timeline-v73.json", "onder-de-lampen-compare-v72-v73.mp4", "onder-de-lampen-compare-branding-v73.mp4", "alles-uit-eigen-tuin-original.mp4", "alles-uit-eigen-tuin-branded.mp4", "v5-workspace.png", "v5-collection.png", "v5-arrive.png", "v5-purple.png", "v5-bow.png", "v5-group.png"]);

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const allowed = potEditAllowed(localPotGate(request, user.email));
  if (!allowed) return NextResponse.json({ ok: false }, { status: 404 });
  const file = new URL(request.url).searchParams.get("file");
  if (!file) {
    let record: unknown = null;
    try { record = JSON.parse(await readFile(path.join(approvedOpeningDir(), "record.json"), "utf8")); } catch { record = null; }
    const dryRun = await writeOpeningClipDryRun();
    return NextResponse.json({ available: true, record, terraceReady: await terraceResultReady(), dryRun });
  }
  if (!FILES.has(file)) return NextResponse.json({ ok: false }, { status: 404 });
  const dir = approvedOpeningDir();
  const target = file === "opening.png"
    ? await existing(path.join(dir, "protected.png"), path.join(dir, "original.png"))
    : file === "terrace-result.png"
      ? path.join(dir, "terrace", "result.png")
      : file === "opening-5.60.mp4"
        ? path.join(dir, "clip", "opening-5.60.mp4")
        : file === "opening-plus-entrance.mp4"
          ? path.join(dir, "clip", "opening-plus-entrance.mp4")
          : file.startsWith("onder-de-lampen-") || file.startsWith("alles-uit-eigen-tuin-") || file === "v5-workspace.png" || file === "v5-collection.png" || file === "v5-arrive.png" || file === "v5-purple.png" || file === "v5-bow.png" || file === "v5-group.png"
            ? path.join(dir, "clip", file)
          : file === "entrance-plate.png"
            ? path.join(dir, "entrance", "plate.png")
            : path.join(dir, file);
  try {
    if (file.endsWith(".mp4") || file.endsWith(".wav")) {
      const info = await stat(target);
      const download = new URL(request.url).searchParams.get("download") === "1";
      const headers = new Headers({
        "Content-Type": file.endsWith(".wav") ? "audio/wav" : "video/mp4",
        "Cache-Control": "no-store",
        "Accept-Ranges": "bytes",
        "Content-Disposition": contentDispositionHeader(download ? "attachment" : "inline", file),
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
        return new NextResponse(Readable.toWeb(createReadStream(target, { start, end })) as ReadableStream, { status: 206, headers });
      }
      headers.set("Content-Length", String(info.size));
      return new NextResponse(Readable.toWeb(createReadStream(target)) as ReadableStream, { headers });
    }
    const bytes = await readFile(target);
    const contentType = file.endsWith(".jpg") || file.endsWith(".jpeg")
      ? "image/jpeg"
      : file.endsWith(".srt")
        ? "application/x-subrip"
        : file.endsWith(".json")
          ? "application/json"
          : "image/png";
    return new NextResponse(bytes, { headers: { "Content-Type": contentType, "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, code: "NOT_READY" }, { status: 404 });
  }
}

async function existing(preferred: string, fallback: string): Promise<string> {
  try {
    await readFile(preferred);
    return preferred;
  } catch {
    return fallback;
  }
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = await request.json().catch(() => null) as { confirmedLabel?: string; projectId?: string } | null;
  if (body?.confirmedLabel === OPENING_CLIP_LABEL) {
    const gate = localOpeningClipGate(request, user.email);
    const result = await confirmOpeningClip({
      confirmedLabel: body.confirmedLabel,
      projectId: body.projectId ?? "",
      ownerEmail: user.email,
      ownerId: user.id,
      localFixture: gate.localFixture,
      localDatabase: gate.localDatabase,
      localHost: gate.localHost,
      selectionApproved: true,
    });
    return NextResponse.json(result.body, { status: result.status });
  }
  if (body?.confirmedLabel === TERRACE_ACCEPT_LABEL) {
    const gate = localTerraceGate(request, user.email);
    const result = await confirmTerraceEdit({
      confirmedLabel: body.confirmedLabel,
      projectId: body.projectId ?? "",
      ownerEmail: user.email,
      ownerId: user.id,
      localFixture: gate.localFixture,
      localDatabase: gate.localDatabase,
      localHost: gate.localHost,
      selectionApproved: true,
    });
    return NextResponse.json(result.body, { status: result.status });
  }
  const gate = localPotGate(request, user.email);
  const result = await confirmPotEdit({
    confirmedLabel: body?.confirmedLabel ?? "",
    projectId: body?.projectId ?? "",
    ownerEmail: user.email,
    ownerId: user.id,
    localFixture: gate.localFixture,
    localDatabase: gate.localDatabase,
    localHost: gate.localHost && body?.confirmedLabel === POT_ACCEPT_LABEL,
    selectionApproved: body?.confirmedLabel === POT_ACCEPT_LABEL,
  });
  return NextResponse.json(result.body, { status: result.status });
}
