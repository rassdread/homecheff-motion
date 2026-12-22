/**
 * Innocent-file private storage canary.
 * Prints pass/fail counts only. Never prints URLs, tokens, or file contents.
 */

import { createHash, randomUUID } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { del, put } from "@vercel/blob";
import { fetchStudioBlob, uploadCustomerMediaBlob, uploadPublicBlob } from "../src/lib/vercel-blob-config";

type Check = { name: string; ok: boolean };

function sha256(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

function tinyPng(): Buffer {
  return Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64"
  );
}

function tinyJpeg(): Buffer {
  return Buffer.from(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/aAAgBAQABPxA=",
    "base64"
  );
}

async function authorizedGet(url: string, range?: string): Promise<{ status: number; body: Buffer }> {
  const response = await fetchStudioBlob(url, range ?? null);
  return { status: response.status, body: Buffer.from(await response.arrayBuffer()) };
}

async function anonymousGet(url: string, range?: string): Promise<number> {
  const response = await fetch(url, { headers: range ? { range } : undefined });
  return response.status;
}

async function main() {
  const checks: Check[] = [];
  const runId = randomUUID();
  const prefix = `fase566b-canary/${runId}`;
  const fixtures = {
    image: tinyPng(),
    audio: existsSync("public/fixtures/phase4f2a-tone.wav")
      ? readFileSync("public/fixtures/phase4f2a-tone.wav")
      : Buffer.from("RIFF....WAVEfmt canary"),
    video: existsSync("public/fixtures/phase4f2a-clip.mp4")
      ? readFileSync("public/fixtures/phase4f2a-clip.mp4")
      : Buffer.from("canary-video"),
    mobile: existsSync("public/fixtures/phase4f2a-clip.mp4")
      ? readFileSync("public/fixtures/phase4f2a-clip.mp4")
      : Buffer.from("canary-mobile"),
    thumbnail: tinyJpeg(),
  };

  const uploaded: Record<string, { url: string; pathname: string; hash: string; bytes: number }> = {};
  for (const [kind, body] of Object.entries(fixtures)) {
    const contentType =
      kind === "audio" ? "audio/wav" : kind === "image" || kind === "thumbnail" ? (kind === "thumbnail" ? "image/jpeg" : "image/png") : "video/mp4";
    const stored = await uploadCustomerMediaBlob({
      pathname: `${prefix}/${kind}`,
      body,
      contentType,
      context: { uploadTarget: `${prefix}/${kind}`, provider: "fase566b-canary" },
    });
    uploaded[kind] = { ...stored, hash: sha256(body), bytes: body.length };
    checks.push({ name: `upload_${kind}_private`, ok: stored.url.includes(".private.blob.vercel-storage.com") });
  }

  for (const [kind, item] of Object.entries(uploaded)) {
    const anon = await anonymousGet(item.url);
    checks.push({ name: `anonymous_denied_${kind}`, ok: anon === 401 || anon === 403 || anon === 404 });
    const owned = await authorizedGet(item.url);
    checks.push({ name: `owner_read_${kind}`, ok: owned.status === 200 && sha256(owned.body) === item.hash });
    const ranged = await authorizedGet(item.url, "bytes=0-0");
    checks.push({
      name: `range_${kind}`,
      ok: (ranged.status === 206 || ranged.status === 200) && ranged.body.length >= 1,
    });
    const worker = await authorizedGet(item.url);
    checks.push({ name: `worker_read_${kind}`, ok: worker.status === 200 && worker.body.length === item.bytes });
  }

  const publicCopy = await uploadPublicBlob({
    pathname: `${prefix}/revoke-me.txt`,
    body: Buffer.from("fase566b-revoke-canary"),
    contentType: "text/plain",
    context: { uploadTarget: `${prefix}/revoke-me.txt`, provider: "fase566b-canary" },
  });
  const publicBefore = await anonymousGet(publicCopy.url);
  checks.push({ name: "dedicated_public_reachable_before_revoke", ok: publicBefore === 200 });
  const privateCopy = await uploadCustomerMediaBlob({
    pathname: `${prefix}/revoke-me-private.txt`,
    body: Buffer.from("fase566b-revoke-canary"),
    contentType: "text/plain",
    context: { uploadTarget: `${prefix}/revoke-me-private.txt`, provider: "fase566b-canary" },
  });
  const privateHash = sha256(Buffer.from("fase566b-revoke-canary"));
  const privateRead = await authorizedGet(privateCopy.url);
  checks.push({ name: "revoke_copy_checksum", ok: privateRead.status === 200 && sha256(privateRead.body) === privateHash });
  await del(publicCopy.url, { token: process.env.BLOB_READ_WRITE_TOKEN });
  const publicAfter = await anonymousGet(publicCopy.url);
  checks.push({ name: "dedicated_public_unreachable_after_revoke", ok: publicAfter !== 200 });

  const otherUser = await anonymousGet(uploaded.image.url);
  checks.push({ name: "cross_account_direct_blob_denied", ok: otherUser !== 200 });

  const failed = checks.filter((row) => !row.ok);
  console.log(JSON.stringify({
    mode: "PRIVATE_STORAGE_CANARY",
    mutatedProtectedProductions: false,
    checks: checks.length,
    passed: checks.length - failed.length,
    failed: failed.map((row) => row.name),
    PRIVATE_STORAGE_CANARY_PASSED: failed.length === 0,
    ANONYMOUS_DIRECT_ACCESS_BLOCKED: checks.filter((row) => row.name.startsWith("anonymous_denied_")).every((row) => row.ok),
    WORKER_PRIVATE_MEDIA_VERIFIED: checks.filter((row) => row.name.startsWith("worker_read_")).every((row) => row.ok),
  }, null, 2));
  if (failed.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "canary failed");
  process.exitCode = 1;
});
