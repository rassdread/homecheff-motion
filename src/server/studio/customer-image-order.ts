/**
 * Customer approval for the two prepared stills.
 * Uses the existing image-edit call. A local fixture answers without a paid request.
 * A real request is the same call with the provider forced, and only after release.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import {
  buildOpenAiImageEditFormData,
  fetchOpenAiImageEdits,
  resolveLiveImageEditModel,
} from "@/lib/openai-image-generation";
import { pngDimensions, priceImageEditUsage } from "@/lib/internal-reference-edit";
import { fulfillDynamicOrder } from "@/lib/studio-2-dynamic-execution";
import { matchProductionApproval } from "@/lib/studio-2-production-approval";
import { productionContentHash, type CharacterStyle } from "@/lib/studio-2-production-order";
import { LIVE_LOOK_ORDER_KEY, PREPARED_LOOK_PLATES, SIMULATED_LOOK_ORDER_KEY, lookOrderDecision, nextPlateAllowed, twoLookPlateQuote } from "@/lib/studio-2-look-order";
import { readProductionApprovals } from "@/server/studio/production-approval-store";
import { prisma } from "@/lib/prisma";
import { LOCAL_TEST_CUSTOMER_EMAIL } from "@/server/auth/local-test-customer";
import { getLibraryAssetForOwner } from "@/server/studio-library/library-asset-service";
import { resolveStoredMediaFile } from "@/server/studio/studio-2-media-store";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";
import { productionLockPromptForCharacters } from "@/lib/studio-character-production-lock";

const KEEP = "Keep the same person, the same face and the existing style. Do not add a second character. Leave the mouth closed. Do not change the voice.";

function lookLockPrompt(name: string): string {
  return `${KEEP} ${productionLockPromptForCharacters([{ id: name, name }])}`;
}

type PlateResult = {
  name: string;
  change: string;
  referenceUrl: string;
  resultUrl: string | null;
  stored: boolean;
  originalKept: boolean;
  httpStatus: number | null;
  width: number | null;
  height: number | null;
  costUsd: number | null;
  billing: "measured" | "unclear";
};

type OrderBody = {
  confirmed?: boolean;
  simulate?: boolean;
  executeLive?: boolean;
  idempotencyKey?: string;
  dynamic?: {
    message?: string;
    characterName?: string;
    style?: CharacterStyle;
    projectId?: string;
    versionId?: string;
    referenceIds?: string[];
    ceilingUsd?: number;
  };
};

export type LookOrderResult = {
  status: number;
  body: Record<string, unknown>;
};

function orderFile(key: string): string {
  return path.join(process.cwd(), ".local-media", "orders", `${key}.json`);
}

function claim(key: string): "new" | "done" | "running" {
  const file = orderFile(key);
  mkdirSync(path.dirname(file), { recursive: true });
  try {
    writeFileSync(file, JSON.stringify({ status: "running" }), { flag: "wx" });
    return "new";
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "EEXIST") throw error;
    const row = JSON.parse(readFileSync(file, "utf8")) as { status?: string; body?: Record<string, unknown> };
    return row.status === "completed" ? "done" : "running";
  }
}

function completedBody(key: string): Record<string, unknown> | null {
  try {
    const row = JSON.parse(readFileSync(orderFile(key), "utf8")) as { status?: string; body?: Record<string, unknown> };
    return row.status === "completed" && row.body ? row.body : null;
  } catch {
    return null;
  }
}

async function sourceBytes(ownerId: string, referenceUrl: string): Promise<{ bytes: Buffer; contentType: string } | null> {
  const library = /\/api\/studio\/library\/media\/([a-z0-9]+)/i.exec(referenceUrl);
  if (library) {
    const asset = await getLibraryAssetForOwner(library[1], ownerId);
    if (!asset || asset.backingStore !== "local_media") return null;
    const file = resolveStoredMediaFile(asset.storageKey, ownerId);
    if (!file) return null;
    const bytes = await readFile(file);
    if (bytes.length < 1000 || bytes.length > 8_000_000) return null;
    return { bytes, contentType: asset.mimeType || "image/png" };
  }
  if (!referenceUrl.startsWith("https://")) return null;
  const { downloadStudioMedia } = await import("@/lib/vercel-blob-config");
  const response = await downloadStudioMedia(referenceUrl, 8000);
  if (!response.ok) return null;
  const contentType = response.headers.get("content-type")?.split(";")[0]?.trim() || "";
  if (!contentType.startsWith("image/")) return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 1000 || bytes.length > 8_000_000) return null;
  return { bytes, contentType };
}

export async function runCustomerLookOrder(ownerId: string, email: string, input: OrderBody): Promise<LookOrderResult> {
  let localDatabase = true;
  try {
    assertLocalTestDatabase();
  } catch {
    localDatabase = false;
  }
  if (input.dynamic?.message && input.dynamic.characterName && input.dynamic.style) {
    return fulfillDynamicOrder({
      message: input.dynamic.message,
      characterName: input.dynamic.characterName,
      style: input.dynamic.style,
      approvals: readProductionApprovals(),
      now: new Date().toISOString(),
      customerId: ownerId,
      projectId: input.dynamic.projectId ?? "",
      versionId: input.dynamic.versionId ?? "",
      referenceIds: input.dynamic.referenceIds ?? [],
      ceilingUsd: input.dynamic.ceilingUsd ?? 0,
      localOwner: localDatabase && localCreativeFixtureEnabled() && email === LOCAL_TEST_CUSTOMER_EMAIL,
      adapter: input.simulate === true ? "simulated" : "live",
    });
  }
  const quote = twoLookPlateQuote();
  const decision = lookOrderDecision({
    fixture: localCreativeFixtureEnabled(),
    localDatabase,
    owner: email === LOCAL_TEST_CUSTOMER_EMAIL,
    confirmed: input.confirmed === true,
    simulate: input.simulate === true,
    executeLive: input.executeLive === true,
    released: process.env.STUDIO_REAL_IMAGE_ORDER === "1",
    expectedUsd: quote.expectedUsd,
    maximumUsd: quote.maximumUsd,
  });
  if (decision.action === "refuse" && decision.code !== "LIVE_NOT_RELEASED") {
    return { status: decision.code === "APPROVAL_REQUIRED" ? 400 : 403, body: { ok: false, code: decision.code, providerCalls: 0, hcReserved: 0, hcConsumed: 0 } };
  }
  const key = input.idempotencyKey?.trim() ?? "";
  if (!/^[a-z0-9-]{8,80}$/i.test(key)) {
    return { status: 400, body: { ok: false, code: "IDEMPOTENCY_KEY_REQUIRED", providerCalls: 0, hcReserved: 0, hcConsumed: 0 } };
  }
  if (decision.action === "live" && key === SIMULATED_LOOK_ORDER_KEY) {
    return { status: 409, body: { ok: false, code: "SIMULATION_RECORD", providerCalls: 0, hcReserved: 0, hcConsumed: 0 } };
  }
  if (decision.action === "simulate" && key === LIVE_LOOK_ORDER_KEY) {
    return { status: 409, body: { ok: false, code: "LIVE_RECORD", providerCalls: 0, hcReserved: 0, hcConsumed: 0 } };
  }
  const finished = completedBody(key);
  if (finished) {
    return { status: 200, body: { ...finished, duplicate: true, providerCalls: 0, hcReserved: 0, hcConsumed: 0 } };
  }
  if (input.executeLive === true) {
    const approval = matchProductionApproval({
      approvals: readProductionApprovals(),
      now: new Date().toISOString(),
      customerId: ownerId,
      projectId: "",
      versionId: "",
      parts: [],
      referenceIds: [],
      contentHash: productionContentHash({ key, confirmed: input.confirmed === true }),
      costUsd: quote.expectedUsd,
    });
    if (!approval.ok) {
      return { status: 403, body: { ok: false, code: approval.code, sent: false, providerCalls: 0, hcReserved: 0, hcConsumed: 0 } };
    }
    return { status: 409, body: { ok: false, code: "DYNAMIC_ORDER_REQUIRED", sent: false, providerCalls: 0, hcReserved: 0, hcConsumed: 0 } };
  }
  const characters = await prisma.studioCharacter.findMany({
    where: { ownerId, name: { in: PREPARED_LOOK_PLATES.map((plate) => plate.name) } },
    select: { name: true, referenceImageUrl: true, voiceEnabled: true },
  });
  const plates = [];
  for (const prepared of PREPARED_LOOK_PLATES) {
    const row = characters.find((item) => item.name === prepared.name);
    if (!row?.referenceImageUrl) {
      return { status: 409, body: { ok: false, code: "SOURCE_UNAVAILABLE", missing: prepared.name, providerCalls: 0, hcReserved: 0, hcConsumed: 0 } };
    }
    const source = await sourceBytes(ownerId, row.referenceImageUrl);
    if (!source) {
      return { status: 409, body: { ok: false, code: "SOURCE_UNAVAILABLE", missing: prepared.name, providerCalls: 0, hcReserved: 0, hcConsumed: 0 } };
    }
    plates.push({ prepared, referenceUrl: row.referenceImageUrl, voiceKept: row.voiceEnabled, source });
  }
  const model = resolveLiveImageEditModel();
  if (decision.action === "refuse") {
    const sample = plates[0];
    const form = buildOpenAiImageEditFormData({
      model,
      prompt: `${sample.prepared.prompt} ${lookLockPrompt(sample.prepared.name)}`,
      size: "1024x1536",
      imageBuffer: sample.source.bytes,
      imageContentType: sample.source.contentType,
      n: 1,
    });
    return {
      status: 409,
      body: {
        ok: false,
        code: "LIVE_NOT_RELEASED",
        payloadValidated: form.has("model") && form.has("image"),
        model,
        endpoint: "POST /v1/images/edits",
        sent: false,
        providerCalls: 0,
        hcReserved: 0,
        hcConsumed: 0,
        expectedUsd: quote.expectedUsd,
        maximumUsd: quote.maximumUsd,
      },
    };
  }
  const held = claim(key);
  if (held === "running") {
    return { status: 409, body: { ok: false, code: "ORDER_IN_PROGRESS", providerCalls: 0, hcReserved: 0, hcConsumed: 0 } };
  }
  if (held === "done") {
    const previous = completedBody(key);
    return { status: 200, body: { ...(previous ?? { ok: true }), duplicate: true, providerCalls: 0, hcReserved: 0, hcConsumed: 0 } };
  }
  const results: PlateResult[] = [];
  let providerCalls = 0;
  let spentUsd = 0;
  let stopped: string | null = null;
  for (const [index, plate] of plates.entries()) {
    const estimate = plate.prepared.name === "Sergio" ? quote.sergioUsd : quote.designerUsd;
    if (decision.action === "live" && index > 0 && !nextPlateAllowed(spentUsd, estimate, quote.maximumUsd)) {
      stopped = "BUDGET_REMAINING";
      break;
    }
    const response = await fetchOpenAiImageEdits({
      apiKey: process.env.OPENAI_API_KEY?.trim() || "local-fixture",
      forceLiveProvider: decision.action === "live",
      edit: {
        model,
        prompt: `${plate.prepared.prompt} ${lookLockPrompt(plate.prepared.name)}`,
        size: "1024x1536",
        quality: "max",
        imageBuffer: plate.source.bytes,
        imageFilename: `${plate.prepared.name.toLowerCase()}.png`,
        imageContentType: plate.source.contentType,
        n: 1,
        outputFormat: "png",
      },
      logContext: { helperPath: "runCustomerLookOrder", route: "customer-image-order" },
    });
    providerCalls += 1;
    const payload = (await response.json().catch(() => null)) as { data?: Array<{ b64_json?: string }>; usage?: unknown } | null;
    const encoded = payload?.data?.[0]?.b64_json;
    if (!response.ok || !encoded) {
      writeFileSync(orderFile(key), JSON.stringify({ status: "unclear", providerCalls, results }));
      return { status: 502, body: { ok: false, code: "PROVIDER_UNCLEAR", providerCalls, hcReserved: 0, hcConsumed: 0, plates: results } };
    }
    const bytes = Buffer.from(encoded, "base64");
    const directory = path.join(process.cwd(), ".local-media", "orders", key);
    mkdirSync(directory, { recursive: true });
    writeFileSync(path.join(directory, `${plate.prepared.name.toLowerCase()}.png`), bytes);
    const cost = decision.action === "live" ? priceImageEditUsage(payload?.usage) : { textTokens: 0, imageInputTokens: 0, imageOutputTokens: 0, usd: 0 };
    const size = pngDimensions(bytes);
    if (decision.action === "live" && !cost) {
      results.push({
        name: plate.prepared.name,
        change: plate.prepared.change,
        referenceUrl: plate.referenceUrl,
        resultUrl: `/api/studio/customer-image-order?result=${encodeURIComponent(plate.prepared.name)}`,
        stored: true,
        originalKept: true,
        httpStatus: response.status,
        width: size?.width ?? null,
        height: size?.height ?? null,
        costUsd: null,
        billing: "unclear",
      });
      writeFileSync(orderFile(key), JSON.stringify({ status: "unclear", providerCalls, results }));
      return { status: 502, body: { ok: false, code: "BILLING_UNCLEAR", providerCalls, hcReserved: 0, hcConsumed: 0, plates: results, providerCostUsd: null } };
    }
    const usd = Math.round((cost?.usd ?? 0) * 1_000_000) / 1_000_000;
    spentUsd = Math.round((spentUsd + usd) * 1_000_000) / 1_000_000;
    results.push({
      name: plate.prepared.name,
      change: plate.prepared.change,
      referenceUrl: plate.referenceUrl,
      resultUrl: decision.action === "live" ? `/api/studio/customer-image-order?result=${encodeURIComponent(plate.prepared.name)}` : null,
      stored: true,
      originalKept: true,
      httpStatus: response.status,
      width: size?.width ?? null,
      height: size?.height ?? null,
      costUsd: usd,
      billing: "measured",
    });
    if (decision.action === "live" && spentUsd > quote.maximumUsd) {
      stopped = "BUDGET_EXCEEDED";
      break;
    }
  }
  const body = {
    ok: stopped == null,
    code: stopped,
    simulated: decision.action === "simulate",
    sent: decision.action === "live",
    stopped,
    model,
    endpoint: "POST /v1/images/edits",
    payloadValidated: true,
    plates: results,
    expectedUsd: quote.expectedUsd,
    maximumUsd: quote.maximumUsd,
    providerCostUsd: decision.action === "live" ? spentUsd : 0,
    providerCalls,
    hcReserved: 0,
    hcConsumed: 0,
  };
  writeFileSync(orderFile(key), JSON.stringify({ status: "completed", body }));
  return { status: 200, body };
}

export function readLivePlate(name: string): Buffer | null {
  const file = name === "DESIGNER" ? "designer.png" : name === "Sergio" ? "sergio.png" : null;
  if (!file) return null;
  try {
    return readFileSync(path.join(process.cwd(), ".local-media", "orders", LIVE_LOOK_ORDER_KEY, file));
  } catch {
    return null;
  }
}

export async function describeCustomerLookOrder(ownerId: string, email: string): Promise<LookOrderResult> {
  if (!localCreativeFixtureEnabled() || email !== LOCAL_TEST_CUSTOMER_EMAIL) {
    return { status: 403, body: { ok: false, code: "UNPRICED_PROVIDER_BLOCKED" } };
  }
  try {
    assertLocalTestDatabase();
  } catch {
    return { status: 403, body: { ok: false, code: "LOCAL_DATABASE_REQUIRED" } };
  }
  const characters = await prisma.studioCharacter.findMany({
    where: { ownerId, name: { in: PREPARED_LOOK_PLATES.map((plate) => plate.name) } },
    select: { name: true, referenceImageUrl: true },
  });
  const quote = twoLookPlateQuote();
  const plates = PREPARED_LOOK_PLATES.map((plate) => {
    const row = characters.find((item) => item.name === plate.name);
    return { name: plate.name, change: plate.change, referenceUrl: row?.referenceImageUrl ?? "" };
  });
  if (plates.some((plate) => !plate.referenceUrl)) {
    return { status: 409, body: { ok: false, code: "SOURCE_UNAVAILABLE", plates } };
  }
  type StoredLookOrder = { status?: string; body?: { providerCostUsd?: number; plates?: Array<{ name: string; resultUrl?: string | null }> } };
  let stored: StoredLookOrder | null = null;
  try {
    stored = JSON.parse(readFileSync(orderFile(LIVE_LOOK_ORDER_KEY), "utf8")) as StoredLookOrder;
  } catch {
    stored = null;
  }
  const done = stored?.status === "completed" && stored.body?.plates?.length === PREPARED_LOOK_PLATES.length;
  return {
    status: 200,
    body: {
      ok: true,
      ordered: done,
      model: resolveLiveImageEditModel(),
      plates: plates.map((plate) => ({
        ...plate,
        resultUrl: done ? stored?.body?.plates?.find((item) => item.name === plate.name)?.resultUrl ?? null : null,
      })),
      expectedUsd: quote.expectedUsd,
      maximumUsd: quote.maximumUsd,
      providerCostUsd: done ? stored?.body?.providerCostUsd ?? null : null,
      hcReserved: 0,
      hcConsumed: 0,
    },
  };
}
