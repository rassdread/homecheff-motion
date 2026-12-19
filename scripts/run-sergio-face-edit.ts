/**
 * One approved Sergio face edit. A started or finished ledger is never sent again.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { executeInternalReferenceEdit } from "../src/lib/internal-reference-edit";
import { localCreativeFixtureEnabled } from "../src/lib/local-creative-fixture";
import { sergioFaceReferenceRequest } from "../src/lib/sergio-face-reference";
import { resolveAcceptanceMedia } from "../src/lib/studio-acceptance-media";

function loadEnv(file: string, override: boolean) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;
    if (!override && process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^"|"$/g, "");
  }
}

loadEnv(".env", false);
loadEnv(".env.local", true);

async function main() {
  if (!process.env.OPENAI_API_KEY) {
    console.log("NO_KEY");
    process.exit(1);
  }
  if (!localCreativeFixtureEnabled()) {
    console.log("FIXTURE_OFF");
    process.exit(1);
  }
  const request = sergioFaceReferenceRequest();
  const dir = process.env.HC_ACCEPTANCE_MEDIA_DIR ?? "";
  const primary = resolveAcceptanceMedia(dir, request.sentFiles[0]);
  if (!primary) throw new Error("Missing primary source.");
  const root = path.dirname(path.dirname(primary.file));
  const bridgeCrop = path.join(root, "sergio-references", "send-crops", "bridge-body-only.jpg");
  if (!existsSync(bridgeCrop)) throw new Error("Missing bridge crop.");
  const additional = request.sentFiles.slice(1).map((file) => {
    const bytes = file === "sergio-bridge-full.jpg"
      ? readFileSync(bridgeCrop)
      : readFileSync(resolveAcceptanceMedia(dir, file)?.file ?? "");
    return { filename: file === "sergio-bridge-full.jpg" ? "bridge-body-only.jpg" : file, bytes, contentType: "image/jpeg" };
  });
  const result = await executeInternalReferenceEdit({
    apiKey: process.env.OPENAI_API_KEY,
    model: request.model,
    prompt: request.prompt,
    size: request.size,
    quality: request.quality,
    sourceFile: request.sentFiles[0],
    sourceBytes: readFileSync(primary.file),
    sourceContentType: "image/jpeg",
    additionalImages: additional,
    outputPng: path.join(root, "sergio-references", "sergio-face-master.png"),
    ledgerFile: path.join(root, "sergio-references", "sergio-face-master.json"),
    provenance: "Owner-approved single edit. Nine originals kept. Bridge sent as a body crop without other people. Journey plates were not attached. Not a customer identity until visual approval.",
  });
  const cost = result.record.cost;
  console.log(JSON.stringify({
    calledProvider: result.calledProvider,
    status: result.record.status,
    httpStatus: result.record.httpStatus ?? null,
    technicalOk: result.technicalOk,
    usageComplete: result.usageComplete,
    textTokens: cost?.textTokens ?? null,
    imageInputTokens: cost?.imageInputTokens ?? null,
    imageOutputTokens: cost?.imageOutputTokens ?? null,
    costUsd: cost?.usd ?? null,
    width: result.record.width ?? null,
    height: result.record.height ?? null,
    sent: request.sentFiles.length,
    error: result.record.error ?? null,
  }));
}

main().catch((error) => {
  console.log(error instanceof Error ? error.message : "FAILED");
  process.exit(1);
});
