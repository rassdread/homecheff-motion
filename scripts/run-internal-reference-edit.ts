/**
 * One local run of the two prepared reference edits.
 * A started or finished ledger is never sent again.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { brandMasterRequests } from "../src/lib/brand-character-masters";
import { executeInternalReferenceEdit, secondReferenceEditAllowed } from "../src/lib/internal-reference-edit";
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
if (!process.env.OPENAI_API_KEY) {
  console.log("NO_KEY");
  process.exit(1);
}

const provenance = "Library still authorized by the owner as the edit input. The file does not name its generator. The new output belongs to the account under the OpenAI terms. Sonic frames were not attached.";

async function runOne(input: {
  sourceName: string;
  outputName: string;
  ledgerName: string;
  model: string;
  prompt: string;
  size: string;
  quality: string;
}) {
  const dir = process.env.HC_ACCEPTANCE_MEDIA_DIR ?? "";
  const source = resolveAcceptanceMedia(dir, input.sourceName);
  if (!source) throw new Error("Missing source file.");
  const root = path.dirname(path.dirname(source.file));
  const outputPng = path.join(root, "phase4f4n", input.outputName);
  const ledgerFile = path.join(root, "phase4f4n", input.ledgerName);
  return executeInternalReferenceEdit({
    apiKey: process.env.OPENAI_API_KEY ?? "",
    model: input.model,
    prompt: input.prompt,
    size: input.size,
    quality: input.quality,
    sourceFile: input.sourceName,
    sourceBytes: readFileSync(source.file),
    outputPng,
    ledgerFile,
    provenance,
  });
}

function report(label: string, result: Awaited<ReturnType<typeof runOne>>) {
  const cost = result.record.cost;
  console.log(JSON.stringify({
    label,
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
    error: result.record.error ?? null,
  }));
}

async function main() {
const masters = brandMasterRequests();
const cheff = await runOne({
  sourceName: masters.cheff.sourceFile,
  outputName: "cheff-neutral-master.png",
  ledgerName: "cheff-neutral-master.json",
  model: masters.cheff.model,
  prompt: masters.cheff.prompt,
  size: masters.cheff.size,
  quality: masters.cheff.quality,
});
report("cheff", cheff);
if (!secondReferenceEditAllowed({ costUsd: cheff.costUsd, usageComplete: cheff.usageComplete, technicalOk: cheff.technicalOk })) {
  console.log("STOP_AFTER_CHEFF");
  process.exit(0);
}
const rasta = await runOne({
  sourceName: masters.rasta.sourceFile,
  outputName: "rasta-neutral-master.png",
  ledgerName: "rasta-neutral-master.json",
  model: masters.rasta.model,
  prompt: masters.rasta.prompt,
  size: masters.rasta.size,
  quality: masters.rasta.quality,
});
report("rasta", rasta);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "failed";
  console.log(message.replace(/sk-[A-Za-z0-9_-]+/g, "[redacted]"));
  process.exit(1);
});
