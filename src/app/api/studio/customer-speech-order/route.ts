import { readFile, stat } from "node:fs/promises";
import { NextResponse } from "next/server";
import { byteRange } from "@/lib/byte-range";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { LOCAL_TEST_CUSTOMER_EMAIL } from "@/server/auth/local-test-customer";
import { requireActiveUser } from "@/server/auth/permissions";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";
import { describeSpeechAccess } from "@/lib/studio-2-revision";
import { speechProjectById } from "@/lib/studio-2-speech-project";
import { readSpeechManifest, runApprovedSpeechRevision, runCustomerSpeechOrder, runPerformanceSpeech, runWireSpeech } from "@/server/studio/customer-speech-order";

export const runtime = "nodejs";
export const maxDuration = 300;

function localOwner(email: string): boolean {
  if (!localCreativeFixtureEnabled() || email !== LOCAL_TEST_CUSTOMER_EMAIL) return false;
  try {
    assertLocalTestDatabase();
    return true;
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const url = new URL(request.url);
  const projectId = url.searchParams.get("projectId") ?? "";
  const project = speechProjectById(projectId);
  const access = describeSpeechAccess({ email: user.email, ownerEmail: LOCAL_TEST_CUSTOMER_EMAIL });
  if (!project || access.code !== "OK" || !localOwner(user.email) || project.customerId !== "local-steve") {
    return NextResponse.json({ ok: false, code: "NOT_YOUR_PROJECT", message: "Dit project hoort bij een ander account. Je kunt deze opnames niet afspelen.", providerCalls: 0 }, { status: 403 });
  }
  const manifest = await readSpeechManifest(projectId);
  if (!manifest) return NextResponse.json({ ok: false, code: "NOT_READY" }, { status: 404 });
  const lineId = url.searchParams.get("line");
  const mix = url.searchParams.get("mix");
  const revision = url.searchParams.get("revision");
  const pool = revision === "3" ? manifest.wire : revision === "2" ? manifest.performance : revision === "1" ? manifest.revision : manifest.records;
  const file = lineId
    ? pool.find((record) => record.lineId === lineId)?.file
    : mix
      ? manifest.mixes[mix]
      : null;
  if (file) {
    const info = await stat(file);
    const bytes = await readFile(file);
    const headers = new Headers({
      "Content-Type": file.endsWith(".wav") ? "audio/wav" : "audio/mpeg",
      "Cache-Control": "private, no-store",
      "Accept-Ranges": "bytes",
    });
    const range = byteRange(request.headers.get("range"), info.size);
    if (range === "unsatisfiable") {
      headers.set("Content-Range", `bytes */${info.size}`);
      return new NextResponse(null, { status: 416, headers });
    }
    if (range) {
      const slice = bytes.subarray(range.start, range.end + 1);
      headers.set("Content-Range", `bytes ${range.start}-${range.end}/${info.size}`);
      headers.set("Content-Length", String(slice.length));
      return new NextResponse(new Uint8Array(slice), { status: 206, headers });
    }
    headers.set("Content-Length", String(bytes.length));
    return new NextResponse(new Uint8Array(bytes), { headers });
  }
  return NextResponse.json({
    ok: true,
    records: manifest.records.map((record) => ({
      lineId: record.lineId,
      speakerName: record.speakerName,
      voiceName: record.voiceName,
      text: record.text,
      status: record.status,
      durationSeconds: record.durationSeconds,
      costUsd: record.costUsd,
      reused: record.reused,
      maxDb: record.maxDb,
    })),
    mixes: Object.keys(manifest.mixes),
    wire: manifest.wire.map((record) => ({
      lineId: record.lineId,
      speakerName: record.speakerName,
      text: record.text,
      status: record.status,
      durationSeconds: record.durationSeconds,
      costUsd: record.costUsd,
      reused: record.reused,
    })),
    performance: manifest.performance.map((record) => ({
      lineId: record.lineId,
      speakerName: record.speakerName,
      text: record.text,
      status: record.status,
      durationSeconds: record.durationSeconds,
      costUsd: record.costUsd,
      reused: record.reused,
    })),
    revision: manifest.revision.map((record) => ({
      lineId: record.lineId,
      speakerName: record.speakerName,
      text: record.text,
      status: record.status,
      durationSeconds: record.durationSeconds,
      costUsd: record.costUsd,
      reused: record.reused,
    })),
  });
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  if (user.role === "admin") return NextResponse.json({ ok: false, code: "CUSTOMER_REQUIRED" }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { confirmed?: boolean; simulate?: boolean; projectId?: string; revisionId?: string; message?: string } | null;
  if (body?.revisionId === "audio-v4") {
    const result = await runWireSpeech(user.email, { confirmed: body.confirmed === true, projectId: body.projectId, message: body.message });
    return NextResponse.json(result.body, { status: result.status });
  }
  if (body?.revisionId === "audio-v3") {
    const result = await runPerformanceSpeech(user.email, { confirmed: body.confirmed === true, projectId: body.projectId, message: body.message });
    return NextResponse.json(result.body, { status: result.status });
  }
  if (body?.revisionId === "audio-v2") {
    const result = await runApprovedSpeechRevision(user.email, { confirmed: body.confirmed === true, projectId: body.projectId, message: body.message });
    return NextResponse.json(result.body, { status: result.status });
  }
  const result = await runCustomerSpeechOrder(user.email, body ?? {});
  return NextResponse.json(result.body, { status: result.status });
}
